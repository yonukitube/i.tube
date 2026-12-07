const express = require("express");
const path = require("path");
const jwt = require("jsonwebtoken");
const { spawn } = require("child_process");

const PluginManager = require("./core/plugin_manager");
const EventManager = require("./core/events/event_manager");


// ===============================
// Python Agent
// ===============================

// Zeroconf agent disabled: UDP Discovery is used instead.
// const agent = spawn("python", ["agent.py"], {
//     stdio: "inherit"
// });


// ===============================
// Express
// ===============================

const app = express();

// ===============================
// LAN Discovery (mDNS)
// ===============================
require("./core/discovery");


app.use(express.json());


// ===============================
// Events
// ===============================

const events = new EventManager();


// ===============================
// JWT
// ===============================

const JWT_SECRET = "VideoPlatformSecretKey";


// ===============================
// API
// ===============================

const api = {

    registerRoute(route, method, ...handlers){

        if(method === "GET"){

            app.get(
                route,
                ...handlers
            );

        }

        if(method === "POST"){

            app.post(
                route,
                ...handlers
            );

        }

    },


    addPage(folder){

        const pagePath = path.join(
            __dirname,
            "plugins",
            folder,
            "frontend"
        );

        app.use(
            "/" + folder,
            express.static(pagePath)
        );

    },


    auth(req, res, next){

        const header =
            req.headers.authorization;

        if(!header){

            return res.status(401).json({

                success:false,

                error:"Missing token"

            });

        }


        const token =
            header.replace(
                "Bearer ",
                ""
            );


        try{

            const user =
                jwt.verify(
                    token,
                    JWT_SECRET
                );


            req.user = user;

            next();


        }catch(error){

            return res.status(401).json({

                success:false,

                error:"Invalid token"

            });

        }

    },


    jwt: jwt,

    jwtSecret: JWT_SECRET,

    events: events

};


// ===============================
// Plugin Manager
// ===============================

// Socket.IO shared by the live-streaming plugin
const httpServer = require("http").createServer(app);
const liveSocketServer = new (require("socket.io").Server)(httpServer, {
    cors: { origin: false },
    serveClient: true
});

// Expose Socket.IO to plugins before they are activated.
api.io = liveSocketServer;

const pluginManager =
    new PluginManager(api);


pluginManager.loadPlugins()
    .then(() => {
        require("./core/support_console").start();
    })
    .catch(error => {
        console.error("Plugin loading failed:", error);
    });


// ===============================
// Home Page
// ===============================

app.get("/", (req, res)=>{

    res.sendFile(
        path.join(
            __dirname,
            "plugins/web/frontend/index.html"
        )
    );

});


// ===============================
// Uploads
// ===============================

app.use(
    "/uploads",
    express.static(
        path.join(
            __dirname,
            "uploads"
        )
    )
);


// ===============================
// Video Thumbnails
// ===============================

app.use(
    "/thumbnails",
    express.static(
        path.join(
            __dirname,
            "storage/thumbnails"
        )
    )
);


// ===============================
// Web Frontend
// ===============================

app.use(
    express.static(
        path.join(
            __dirname,
            "plugins/web/frontend"
        )
    )
);

// ===============================
// Render / HTTP Server (without Nginx)
// ===============================

let shuttingDown = false;
let server = null;

function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;

    console.log("Stopping i.Tube...");

    const finish = () => {
        console.log("i.Tube server stopped");
        process.exit(0);
    };

    if (server && server.listening) {
        server.close(finish);
        // Avoid waiting forever for lingering connections.
        setTimeout(finish, 3000).unref();
    } else {
        finish();
    }
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

// Render supplies PORT. The fallback keeps local testing convenient.
const PORT = Number(process.env.PORT) || 5900;

server = httpServer.listen(PORT, "0.0.0.0", () => {
    console.log("i.Tube server running on port " + PORT);
});
