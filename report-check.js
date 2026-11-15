
const token=localStorage.token;

function escapeText(value){
    const div=document.createElement("div");
    div.textContent=String(value??"");
    return div.innerHTML;
}

async function loadReports(){
    if(!token){
        location.href="index.html";
        return;
    }

    const box=document.getElementById("reports");

    try{
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);

        let response;
        try {
            response = await fetch("/reports/support", {
                headers: {"Authorization": "Bearer " + token},
                signal: controller.signal
            });
        } finally {
            clearTimeout(timeout);
        }

        const data=await response.json();

        if(response.status===403){
            box.textContent="Support access required.";
            return;
        }

        if(!response.ok||!data.success){
            throw new Error(data.error||"Failed to load reports");
        }

        if(!data.reports.length){
            box.textContent="No reports yet.";
            return;
        }

        box.innerHTML=data.reports.map(report=>`
            <div class="report">
                <h3>${escapeText(report.video_title)}</h3>
                <p>Reporter: ${escapeText(report.reporter_username)}</p>
                <p class="status">Status: ${escapeText(report.status)}</p>
                <p class="reason">${escapeText(report.reason)}</p>
                ${report.video_file ? `
                    <video controls preload="metadata" playsinline
                        style="width:100%;max-height:420px;background:#000;border-radius:8px"
                        src="/videos/watch/${encodeURIComponent(report.video_file)}"></video>
                ` : '<p>Video preview unavailable.</p>'}
                ${report.status==="pending"?`
                    <button class="accept" type="button" data-report-action="accept" data-report-id="${encodeURIComponent(String(report.id))}">Accept Report</button>
                    <button class="reject" type="button" data-report-action="reject" data-report-id="${encodeURIComponent(String(report.id))}">Reject Report</button>
                    <button class="delete" type="button" data-report-action="delete_immediately" data-report-id="${encodeURIComponent(String(report.id))}">Delete Video Immediately</button>
                `:""}
                ${report.video_exists?"":"<p>⚠️ Video no longer exists.</p>"}
            </div>
        `).join("");
    }catch(error){
        box.textContent = error.name === "AbortError"
            ? "Loading timed out. The server did not respond in 8 seconds."
            : "Could not load reports: " + error.message;
    }
}

async function decide(id,action){
    const labels={
        accept:"Accept this report and start the 24-hour deadline?",
        reject:"Reject this report?",
        delete_immediately:"Permanently delete this video immediately?"
    };

    if(!confirm(labels[action]))return;

    try{
        const response=await fetch("/reports/decision/"+encodeURIComponent(id),{
            method:"POST",
            headers:{
                "Content-Type":"application/json",
                "Authorization":"Bearer "+token
            },
            body:JSON.stringify({action})
        });

        const data=await response.json();

        if(!response.ok||!data.success){
            alert("Decision failed (HTTP " + response.status + "): " + (data.error || "Unknown server error"));
            return;
        }

        alert("Decision saved successfully.");
        await loadReports();
    }catch(error){
        alert("Connection error: "+error.message);
    }
}

loadReports();

document.getElementById("reports").addEventListener("click", function(event) {
    const button = event.target.closest("button[data-report-action]");
    if (!button) return;

    decide(
        decodeURIComponent(button.dataset.reportId),
        button.dataset.reportAction
    );
});
