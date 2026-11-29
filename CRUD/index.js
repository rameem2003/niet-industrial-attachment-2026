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

  //   res.end("OK");
});

server.listen(3000, () => {
  console.log("server is running");
});
