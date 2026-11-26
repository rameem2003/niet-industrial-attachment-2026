// path module
const path = require("node:path");
const http = require("node:http");
const fs = require("node:fs/promises");

/**
 * Windows     C:\Users\You\projects\product-cli\data\products.json
 * macOS       /Users/You/projects/product-cli/data/products.json
 * Linux       /home/you/projects/product-cli/data/products.json   ← CI, Docker, most servers
 */

//// C:\Users\User
//
//// windows
//// C:
//
//// linux
//// slash "/" Exp: /home/rameem/donwloads/data.json
//
//let location_join = path.join(__dirname, "datas", "data.json");
//
////let locatin_resolve = path.resolve("data", "data.json");
//
//console.log("path.join " + location_join);
//
//console.log({
//  directory: path.dirname(location_join),
//  basename: path.basename(location_join),
//  ext: path.extname(location_join),
//  file_actual_name: path.basename(location_join, path.extname(location_join)),
//});

//// step 1: create a server
//
//const server = http.createServer((req, res) => {
//  res.end("Hello Rameem");
//});
//
//// step 2: start the server
//
//// http://localhost
//// http://127.0.0.1
//
//server.listen(3000);

// Step 1: Read data.json
// Step 2: Server create
// Step 3: Data send to responce
// Step 4: Server Start

const readData = async () => {
  // Anchor to THIS file, not to the folder the command was run from.
  // path.resolve("datas", "data.json") would depend on process.cwd() and
  // fail with ENOENT when started from another folder (see path.md § 4).
  const file = path.join(__dirname, "datas", "data.json");

  return fs.readFile(file, "utf-8");
};

const PORT = process.env.PORT ?? 3000;

const server = http.createServer(async (req, res) => {
  try {
    const data = await readData();

    // Without a Content-Type the browser guesses (usually text/plain),
    // so JSON consumers may not parse it.
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(data);
  } catch (err) {
    console.error("Failed to read data.json:", err.message);
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Could not read data" }));
  }
});

server.listen(PORT, () => {
  console.log(`server is running → http://localhost:${PORT}`);
});





