# Run the academy on your own computer

This starts the whole JAK Consult CPD Academy (website, server, database) on one computer,
so you can open it at **http://localhost** in your browser. Only that computer can see it.

## 1. Install Docker Desktop (once)

Download it from https://www.docker.com/products/docker-desktop/ and install it.
Open it and wait until it says Docker is running. On Windows, accept the WSL 2 setup if it asks.
Give it at least 4 GB of memory (Docker Desktop → Settings → Resources).

## 2. Get the code

Download https://github.com/Kwameboat/Jakconsult/archive/refs/heads/main.zip and unzip it,
or run `git clone https://github.com/Kwameboat/Jakconsult.git`.

## 3. Start it

Open a terminal in the unzipped folder and run:

- **Windows (PowerShell):** `powershell -ExecutionPolicy Bypass -File local\start.ps1`
- **Mac or Linux:** `./local/start.sh`

The first start builds everything and takes about 10 to 20 minutes. Later starts take under a minute.
When it finishes it prints the admin email and password. They are also in `local/.env`.

Then open **http://localhost** and sign in.

## Everyday use

| To | Run (from the project folder) |
| --- | --- |
| Stop it | `docker compose -f local/docker-compose.yml down` |
| Start it again | the start command above |
| See what it's doing | `docker compose -f local/docker-compose.yml logs -f app` |
| Wipe all data and start fresh | `docker compose -f local/docker-compose.yml down -v`, then delete `local/.env` and `local/.branded` |

Your courses, users and uploads are kept between restarts (in Docker volumes) until you wipe them.

## Turn on the AI tutor (optional)

Get a key at https://openrouter.ai/keys, then in `local/.env` set
`LEARNHOUSE_IS_AI_ENABLED=True` and `LEARNHOUSE_AI_API_KEY=<your key>`, and run the start command again.

## If something goes wrong

- **"port is already allocated" / port 80 in use:** another program (often IIS or Skype on Windows)
  uses port 80. Close it and start again.
- **The build stops with an out-of-memory error:** raise Docker Desktop's memory to 6 GB and start again.
- **Sign-in fails right after the first start:** wait a minute and reload; the server may still be
  setting up the database.
