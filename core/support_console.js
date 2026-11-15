const readline = require("readline");
const database = require("../plugins/accounts/database");

let mode = "hidden";
let selectedUserId = null;
let inputBuffer = "";

function clean(value) {
    return String(value ?? "").replace(/[\x00-\x1f\x7f-\x9f]/g, "");
}

function clearScreen() {
    process.stdout.write("\x1b[2J\x1b[H");
}

async function getUsers() {
    await database.db.read();
    return database.db.data.users || [];
}

async function renderList() {
    mode = "list";
    selectedUserId = null;
    inputBuffer = "";

    const users = await getUsers();

    clearScreen();
    console.log("===== i.Tube Server Control =====");
    console.log("");

    if (!users.length) {
        console.log("No accounts found.");
    } else {
        users.forEach((user, index) => {
            console.log(
                `${index + 1}. ${clean(user.username)}`
            );
        });
    }

    console.log("");
    console.log("Select Account Number:");
    console.log("Ctrl+U: Close Support Console");
}

async function renderAccount() {
    const users = await getUsers();
    const user = users.find(
        item => String(item.id) === String(selectedUserId)
    );

    if (!user) {
        console.log("\nAccount no longer exists.");
        return renderList();
    }

    mode = "account";
    inputBuffer = "";

    clearScreen();
    console.log("===== Support Team Management =====");
    console.log("");
    console.log("Username:", clean(user.username));
    console.log("Account ID:", clean(user.id));
    console.log(
        "Support Team:",
        user.supportTeam === true ? "ENABLED" : "DISABLED"
    );
    console.log("");
    console.log("1. Enable Support Team");
    console.log("2. Disable Support Team");
    console.log("3. Back");
    console.log("");
    console.log("Select Option:");
    console.log("Ctrl+U: Close Support Console");
}

async function saveMembership(enabled) {
    await database.db.read();

    const user = database.db.data.users.find(
        item => String(item.id) === String(selectedUserId)
    );

    if (!user) {
        console.log("\nAccount not found.");
        return renderList();
    }

    user.supportTeam = enabled;
    await database.db.write();

    console.log(
        "\nSupport Team " + (enabled ? "ENABLED" : "DISABLED") +
        " for " + clean(user.username)
    );

    await renderAccount();
}

async function handleEnter() {
    const value = inputBuffer.trim();
    inputBuffer = "";

    if (mode === "list") {
        const users = await getUsers();
        const index = Number(value) - 1;

        if (!/^\d+$/.test(value) || index < 0 || index >= users.length) {
            console.log("\nInvalid account number.");
            return;
        }

        selectedUserId = users[index].id;
        return renderAccount();
    }

    if (mode === "account") {
        if (value === "1") return saveMembership(true);
        if (value === "2") return saveMembership(false);
        if (value === "3") return renderList();

        console.log("\nInvalid option.");
    }
}

function start() {
    if (!process.stdin.isTTY || !process.stdin.setRawMode) {
        console.log("Support Console unavailable: interactive TTY required.");
        return;
    }

    readline.emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.resume();

    process.once("exit", () => {
        try {
            process.stdin.setRawMode(false);
        } catch (_) {}
    });

    console.log("Support Console ready. Press Ctrl+U to open.");

    process.stdin.on("data", async chunk => {
        const data = chunk.toString("utf8");

        for (const char of data) {
            const code = char.charCodeAt(0);

            if (code === 0x15) {
                if (mode === "hidden") {
                    await renderList();
                } else {
                    mode = "hidden";
                    selectedUserId = null;
                    inputBuffer = "";
                    clearScreen();
                    console.log("Support Console closed.");
                    console.log("i.Tube server is running.");
                }
                continue;
            }

            if (code === 0x03) {
                process.emit("SIGINT");
                return;
            }

            if (mode === "hidden") continue;

            if (code === 0x0d || code === 0x0a) {
                await handleEnter();
                continue;
            }

            if (code === 0x7f || code === 0x08) {
                inputBuffer = inputBuffer.slice(0, -1);
                continue;
            }

            if (code >= 0x30 && code <= 0x39 && inputBuffer.length < 8) {
                inputBuffer += char;
                process.stdout.write(char);
            }
        }
    });
}

module.exports = { start };
