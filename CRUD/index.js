const http = require("http");
const fs = require("fs/promises");
const path = require("path");

const FILE = path.join(__dirname, "data", "students.json");

const readFile = async () => {
  let raw = await fs.readFile(FILE, "utf-8");
  return JSON.parse(raw);
};

const writeFile = async (data) => {
  await fs.writeFile(FILE, JSON.stringify(data));
};

const server = http.createServer(async (req, res) => {
  let data = await readFile();

  if (req.url == "/") {
    res.end("This is home");
    return;
  }

  // get request
  if (req.url == "/users" && req.method == "GET") {
    res.writeHead(200, {
      "content-type": "application/json",
    });
    res.end(JSON.stringify(data));
    return;
  }

  // get requset by id
  if (req.url.startsWith("/users") && req.method == "GET") {
    let split = req.url.split("/");
    let param = parseInt(split[split.length - 1]);

    let targetData = data.find((d) => d.id == param);

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ success: true, data: targetData }));
  }

  // post request
  if (req.url == "/users" && req.method == "POST") {
    let body = "";
    req.on("data", (chunk) => {
      //   console.log("Chunk", JSON.parse(chunk));
      body = body + chunk;
    });

    console.log(body);

    // req.closed();

    req.on("end", async () => {
      try {
        const parsed = body ? JSON.parse(body) : {};
        //   console.log("Received user:", parsed);

        let newData = [...data, parsed];

        await writeFile(newData);

        res.writeHead(201, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ received: parsed }));
      } catch (err) {
        console.log(err);

        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Invalid JSON body" }));
      }
    });
  }

  // delete request
  if (req.url.startsWith("/users") && req.method == "DELETE") {
    console.log(req.url.split("/"));
    let split = req.url.split("/");
    let param = parseInt(split[split.length - 1]);
    console.log(param);

    let newData = data.filter((d) => d.id != param);

    await writeFile(newData);

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ success: true }));
  }

  // update request
  if (req.url.startsWith("/users") && req.method == "PATCH") {
    let split = req.url.split("/");
    let param = parseInt(split[split.length - 1]);

    // body data access
    let body = "";
    req.on("data", (chunk) => {
      //   console.log("Chunk", JSON.parse(chunk));
      body = body + chunk;
    });

    req.on("end", async () => {
      let parsedData = JSON.parse(body);

      // array map targeted id match
      let newData = data.map((d) => {
        if (d.id == param) {
          d.name = parsedData.name;
          return d;
        } else {
          return d;
        }
      });

      await writeFile(newData);
    });

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ success: true }));
  }
});

server.listen(3000, () => {
  console.log("server is running");
});
