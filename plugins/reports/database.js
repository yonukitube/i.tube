const { Low } = require("lowdb");
const { JSONFile } = require("lowdb/node");
const path = require("path");

const file = path.join(__dirname, "reports.json");
const adapter = new JSONFile(file);

const db = new Low(adapter, {
    reports: [],
    notifications: [],
    enforcements: []
});

async function initDatabase() {
    await db.read();

    if (!db.data) {
        db.data = {
            reports: [],
            notifications: [],
            enforcements: []
        };
    }

    if (!Array.isArray(db.data.reports)) db.data.reports = [];
    if (!Array.isArray(db.data.notifications)) db.data.notifications = [];
    if (!Array.isArray(db.data.enforcements)) db.data.enforcements = [];

    await db.write();

    console.log("Reports Database Connected");
}

module.exports = {
    db,
    initDatabase
};
