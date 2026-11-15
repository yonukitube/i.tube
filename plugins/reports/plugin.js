const path = require("path");
const fs = require("fs");
const { execFile } = require("child_process");

const reportsDatabase = require("./database");
const videosDatabase = require("../videos/database");
const accountsDatabase = require("../accounts/database");

const reportsDB = reportsDatabase.db;
const videosDB = videosDatabase.db;
const accountsDB = accountsDatabase.db;

const videoPath = path.join(__dirname, "../../storage/videos");
const thumbnailPath = path.join(__dirname, "../../storage/thumbnails");

const trashPath = path.join(__dirname, "../../storage/report-trash");
function archiveVideoFiles(filename) {
    if (!filename || path.basename(filename) !== filename) throw new Error("Unsafe filename");
    fs.mkdirSync(trashPath,{recursive:true});
    const id=Date.now()+"-"+Math.random().toString(16).slice(2);
    const dir=path.join(trashPath,id); fs.mkdirSync(dir);
    const src={video:path.join(videoPath,filename),thumbnail:path.join(thumbnailPath,path.parse(filename).name+".jpg")};
    const out={id,filename,video:null,thumbnail:null};
    try {
        for (const k of ["video","thumbnail"]) {
            if (!fs.existsSync(src[k])) { if(k==="video") throw new Error("Video file missing; deletion cancelled"); continue; }
            const dest=path.join(dir,k==="video"?"video.bin":"thumbnail.jpg");
            fs.renameSync(src[k],dest); out[k]=dest;
        }
        return out;
    } catch(e) {
        for(const k of ["video","thumbnail"]) if(out[k]&&fs.existsSync(out[k])) try{fs.renameSync(out[k],src[k]);}catch(_){}
        try{fs.rmSync(dir,{recursive:true,force:true});}catch(_){}
        throw e;
    }
}
function restoreArchive(a) {
    if(!a||!a.filename||path.basename(a.filename)!==a.filename) throw new Error("Invalid archive");
    const dst={video:path.join(videoPath,a.filename),thumbnail:path.join(thumbnailPath,path.parse(a.filename).name+".jpg")};
    for(const k of ["video","thumbnail"]) if(a[k]&&(!fs.existsSync(a[k])||fs.existsSync(dst[k]))) throw new Error("Cannot safely restore "+k);
    for(const k of ["video","thumbnail"]) if(a[k]) {fs.mkdirSync(path.dirname(dst[k]),{recursive:true});fs.renameSync(a[k],dst[k]);}
    try{fs.rmSync(path.join(trashPath,a.id),{recursive:true,force:true});}catch(_){}
}
function rememberUndo(report,action,video,archive,enforcement,ids) {
    report.undo={action,previous_status:"pending",video:video?JSON.parse(JSON.stringify(video)):null,archive:archive||null,
        enforcement_id:enforcement?enforcement.id:null,notification_ids:ids||[],expires_at:new Date(Date.now()+300000).toISOString()};
}
async function deleteVideoRecord(video) {
    if(!video)return null;
    const i=videosDB.data.videos.findIndex(v=>String(v.id)===String(video.id));
    if(i<0)return null;
    const archive=archiveVideoFiles(video.file);
    videosDB.data.videos.splice(i,1);
    try { await videosDatabase.db.write(); }
    catch(e) {
        videosDB.data.videos.splice(i,0,video);
        try { restoreArchive(archive); } catch(restoreError) { console.error("Archive rollback failed:",restoreError); }
        throw e;
    }
    return archive;
}

function getUser(userId) {
    return accountsDB.data.users.find(
        user => String(user.id) === String(userId)
    );
}

function isSupport(userId) {
    const user = getUser(userId);
    return !!user && user.supportTeam === true;
}


function notify(userId, title, message, extra = {}) {
    const notification = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        user_id: userId,
        title,
        message,
        read: false,
        created_at: new Date().toISOString(),
        ...extra
    };

    reportsDB.data.notifications.push(notification);
    return notification;
}

function getVideo(videoId) {
    return videosDB.data.videos.find(
        video => String(video.id) === String(videoId)
    );
}


async function handleVideoReplacement(videoId, oldFile, newFile) {
    await reportsDatabase.initDatabase();
    await reportsDB.read();

    let changed = false;

    for (const enforcement of reportsDB.data.enforcements) {
        if (
            enforcement.status === "active" &&
            String(enforcement.video_id) === String(videoId) &&
            enforcement.file_at_acceptance === oldFile
        ) {
            enforcement.status = "cancelled";
            enforcement.cancelled_at = new Date().toISOString();

            notify(
                enforcement.owner_id,
                "Video Replaced — " + (enforcement.video_title || "Your video"),
                "Your video file was replaced successfully. The previous removal deadline has been cancelled.",
                { video_id: videoId }
            );

            changed = true;
        }
    }

    if (changed) await reportsDB.write();
}

module.exports = {
    onVideoReplaced: handleVideoReplacement,
    getPublicReviewState(videoId, filename) {
        return !!(reportsDB.data && Array.isArray(reportsDB.data.enforcements) &&
            reportsDB.data.enforcements.some(e=>e.status==="active" &&
            String(e.video_id)===String(videoId) && (!filename || e.file_at_acceptance===filename)));
    },
    getPublicFinalWarningState(videoId, filename) {
        const now=Date.now();
        return !!(reportsDB.data && Array.isArray(reportsDB.data.enforcements) &&
            reportsDB.data.enforcements.some(e=>e.status==="active" &&
            String(e.video_id)===String(videoId) && (!filename || e.file_at_acceptance===filename) &&
            e.final_warning_sent===true && e.final_deadline_at &&
            now < new Date(e.final_deadline_at).getTime()));
    },
    async activate(api) {
        await accountsDatabase.initDatabase();
        await videosDatabase.initDatabase();
        await reportsDatabase.initDatabase();

        api.registerRoute(
            "/reports/mine",
            "GET",
            api.auth,
            async (req, res) => {
                const userId = req.user.id;

                const notifications = reportsDB.data.notifications
                    .filter(item => String(item.user_id) === String(userId))
                    .sort((a, b) =>
                        new Date(b.created_at) - new Date(a.created_at)
                    );

                res.json({
                    success: true,
                    unread: notifications.filter(item => !item.read).length,
                    notifications
                });
            }
        );

        api.registerRoute(
            "/reports/read/:id",
            "POST",
            api.auth,
            async (req, res) => {
                const notification = reportsDB.data.notifications.find(
                    item =>
                        String(item.id) === String(req.params.id) &&
                        String(item.user_id) === String(req.user.id)
                );

                if (!notification) {
                    return res.status(404).json({
                        success: false,
                        error: "Notification not found"
                    });
                }

                notification.read = true;
                await reportsDB.write();

                res.json({ success: true });
            }
        );

        api.registerRoute(
            "/reports/create",
            "POST",
            api.auth,
            async (req, res) => {
                const video = getVideo(req.body.video_id);

                if (!video) {
                    return res.status(404).json({
                        success: false,
                        error: "Video not found"
                    });
                }

                const reason = String(req.body.reason || "").trim();

                if (!reason || reason.length > 1000) {
                    return res.status(400).json({
                        success: false,
                        error: "Invalid report reason"
                    });
                }

                const duplicate = reportsDB.data.reports.find(
                    item =>
                        String(item.reporter_id) === String(req.user.id) &&
                        String(item.video_id) === String(video.id) &&
                        item.status === "pending"
                );

                if (duplicate) {
                    return res.status(409).json({
                        success: false,
                        error: "You already reported this video"
                    });
                }

                const report = {
                    id: Date.now() + Math.floor(Math.random() * 1000),
                    reporter_id: req.user.id,
                    video_id: video.id,
                    video_title: video.title,
                    reason,
                    status: "pending",
                    created_at: new Date().toISOString()
                };

                reportsDB.data.reports.push(report);
                await reportsDB.write();

                res.json({
                    success: true,
                    report
                });
            }
        );

        api.registerRoute(
            "/reports/support",
            "GET",
            api.auth,
            async (req, res) => {
                if (!isSupport(req.user.id)) {
                    return res.status(403).json({
                        success: false,
                        error: "Support access required"
                    });
                }

                const reports = reportsDB.data.reports
                    .map(report => {
                        const video = getVideo(report.video_id);
                        const reporter = getUser(report.reporter_id);

                        return {
                            ...((({ undo, ...safeReport }) => safeReport)(report)),
                            undo_available: !!(report.undo && Date.now() < new Date(report.undo.expires_at).getTime()),
                            video_exists: !!video,
            video_file: video ? video.file : null,
                            video_title: video ? video.title : report.video_title,
                            reporter_username: reporter
                                ? reporter.username
                                : "Unknown"
                        };
                    })
                    .sort((a, b) =>
                        new Date(b.created_at) - new Date(a.created_at)
                    );

                res.json({
                    success: true,
                    reports
                });
            }
        );

        api.registerRoute(
            "/reports/capabilities",
            "GET",
            api.auth,
            async (req, res) => {
                res.json({
                    success: true,
                    supportTeam: isSupport(req.user.id)
                });
            }
        );


        api.registerRoute(
            "/reports/decision/:id",
            "POST",
            api.auth,
            async (req, res) => {
                if (!isSupport(req.user.id)) {
                    return res.status(403).json({
                        success: false,
                        error: "Support access required"
                    });
                }

                const report = reportsDB.data.reports.find(
                    item => String(item.id) === String(req.params.id)
                );

                if (!report || report.status !== "pending") {
                    return res.status(404).json({
                        success: false,
                        error: "Pending report not found"
                    });
                }

                const video = getVideo(report.video_id);
                const action = req.body.action;

                if (action === "reject") {
                    const before=reportsDB.data.notifications.map(n=>n.id);
                    report.status = "rejected";
                    report.decided_at = new Date().toISOString();
                    notify(report.reporter_id,"Report Rejected","Your report was reviewed and rejected.");
                    rememberUndo(report,"reject",video,null,null,reportsDB.data.notifications.filter(n=>!before.includes(n.id)).map(n=>n.id));
                } else if (action === "accept") {
                    if (!video) {
                        return res.status(404).json({
                            success: false,
                            error: "Video no longer exists"
                        });
                    }

                    const enforcement = {
                        id: Date.now() + Math.floor(Math.random() * 1000),
                        report_id: report.id,
                        video_id: video.id,
                        owner_id: video.owner_id,
                        file_at_acceptance: video.file,
                        status: "active",
                        accepted_at: new Date().toISOString(),
                        deadline: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
                    };

                    reportsDB.data.enforcements.push(enforcement);
                    report.status = "accepted";
                    report.enforcement_id = enforcement.id;
                    report.decided_at = new Date().toISOString();

                    const before=reportsDB.data.notifications.map(n=>n.id);
                    notify(video.owner_id,"Report Accepted — "+video.title,
                        "Your video has been reported and accepted for review. You have 24 hours to replace its file.",{video_id:video.id});
                    rememberUndo(report,"accept",video,null,enforcement,reportsDB.data.notifications.filter(n=>!before.includes(n.id)).map(n=>n.id));
                } else if (action === "delete_immediately") {
                    if (!video) {
                        return res.status(404).json({
                            success: false,
                            error: "Video no longer exists"
                        });
                    }

                    const ownerId=video.owner_id, title=video.title;
                    let archive;
                    try { archive=await deleteVideoRecord(video); }
                    catch(e){ return res.status(500).json({success:false,error:"Safe archive failed: "+e.message}); }
                    if(!archive) return res.status(500).json({success:false,error:"Video deletion failed"});
                    const before=reportsDB.data.notifications.map(n=>n.id);
                    report.status="deleted"; report.decided_at=new Date().toISOString();
                    notify(ownerId,"Video Removed — "+title,"Your video was removed following a support decision.",{video_id:report.video_id});
                    rememberUndo(report,"delete",video,archive,null,reportsDB.data.notifications.filter(n=>!before.includes(n.id)).map(n=>n.id));
                } else {
                    return res.status(400).json({
                        success: false,
                        error: "Invalid decision"
                    });
                }

                await reportsDB.write();

                res.json({
                    success: true,
                    status: report.status
                });
            }
        );


        api.registerRoute("/reports/undo/:id","POST",api.auth,async(req,res)=>{
            if(!isSupport(req.user.id)) return res.status(403).json({success:false,error:"Support access required"});
            const report=reportsDB.data.reports.find(r=>String(r.id)===String(req.params.id));
            if(!report||!report.undo) return res.status(404).json({success:false,error:"Undo unavailable"});
            const u=report.undo;
            if(Date.now()>new Date(u.expires_at).getTime()) return res.status(410).json({success:false,error:"Undo expired"});
            try {
                if(u.action==="delete") {
                    if(getVideo(report.video_id)) return res.status(409).json({success:false,error:"Video ID already exists"});
                    restoreArchive(u.archive); videosDB.data.videos.push(u.video); await videosDatabase.db.write();
                } else if(u.action==="accept") {
                    const e=reportsDB.data.enforcements.find(x=>String(x.id)===String(u.enforcement_id));
                    if(e&&e.status==="active"){e.status="cancelled";e.cancelled_at=new Date().toISOString();}
                }
                reportsDB.data.notifications=reportsDB.data.notifications.filter(n=>!(u.notification_ids||[]).includes(n.id));
                report.status=u.previous_status||"pending"; delete report.undo; delete report.enforcement_id;
                report.undone_at=new Date().toISOString(); await reportsDB.write();
                return res.json({success:true,status:report.status});
            } catch(e){return res.status(500).json({success:false,error:"Undo failed: "+e.message});}
        });

        let schedulerRunning = false;

        const reportsScheduler = setInterval(async () => {
            if (schedulerRunning) return;
            schedulerRunning = true;

            try {
                let changed = false;
                const now = Date.now();

                for (const enforcement of reportsDB.data.enforcements) {
                    if (enforcement.status !== "active") continue;

                    const video = getVideo(enforcement.video_id);

                    if (!video || video.file !== enforcement.file_at_acceptance) {
                        enforcement.status = "cancelled";
                        changed = true;
                        continue;
                    }

                    if (!enforcement.final_warning_sent &&
                        now >= new Date(enforcement.deadline).getTime()) {

                        notify(
                            enforcement.owner_id,
                            "Final Warning — " + video.title,
                            "You have one minute to replace this video file before automatic removal.",
                            { video_id: video.id }
                        );

                        enforcement.final_warning_sent = true;
                        enforcement.final_deadline_at = new Date(
                            now + 60000
                        ).toISOString();

                        changed = true;
                        continue;
                    }

                    if (enforcement.final_warning_sent &&
                        enforcement.final_deadline_at &&
                        now >= new Date(enforcement.final_deadline_at).getTime()) {

                        const report=reportsDB.data.reports.find(r=>String(r.id)===String(enforcement.report_id));
                        try {
                            const archive=await deleteVideoRecord(video);
                            if(archive) {
                                enforcement.status="deleted"; enforcement.deleted_at=new Date().toISOString();
                                const before=reportsDB.data.notifications.map(n=>n.id);
                                notify(enforcement.owner_id,"Video Removed — "+enforcement.video_title,
                                    "The video was automatically removed after the final warning.",{video_id:enforcement.video_id});
                                if(report) rememberUndo(report,"delete",video,archive,enforcement,
                                    reportsDB.data.notifications.filter(n=>!before.includes(n.id)).map(n=>n.id));
                                changed=true;
                            }
                        } catch(e) { console.error("Could not archive reported video:",e); }
                    }
                }

                if (changed) {
                    await reportsDB.write();
                }
            } catch (error) {
                console.error("Reports scheduler error:", error);
            } finally {
                schedulerRunning = false;
            }
        }, 5000);

        if (reportsScheduler.unref) reportsScheduler.unref();

        console.log("Reports Plugin Loaded");
    }
};
