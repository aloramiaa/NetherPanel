# NetherPanel - Ultimate Beginner Setup Guide

This guide is designed for beginners. We will set up your own Minecraft Control Panel from scratch on an Ubuntu VPS.

---

## 🛑 1. Prerequisites (Before you start)

1.  **Login to your VPS** as root:
    ```bash
    ssh root@your_server_ip
    ```
2.  **Verify Minecraft Server**:
    *   Ensure your server is at `/root/mcserver`.
    *   Ensure the log file exists at `/root/mcserver/logs/latest.log`.
3.  **Enable RCON**:
    *   Edit your server properties: `nano /root/mcserver/server.properties`
    *   Ensure these lines match exactly:
        ```properties
        enable-rcon=true
        rcon.port=25575
        rcon.password=New@2020
        broadcast-rcon-to-ops=false
        ```
    *   **Restart your Minecraft server** to apply changes (`systemctl restart mcserver`).

---

## 📦 2. Install Required Software

Copy and paste these commands to install Node.js, Nginx, and PM2.

```bash
# 1. Update your system
apt update && apt upgrade -y

# 2. Install Node.js 18
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
apt install -y nodejs nginx git

# 3. Install PM2 (keeps your panel running forever)
npm install -g pm2
```

---

## 📂 3. Create Project Folders

We will create a folder for the panel and separate folders for the backend (server) and frontend (website).

```bash
# Create directories
mkdir -p /opt/netherpanel/backend
mkdir -p /opt/netherpanel/frontend

# Go to the folder
cd /opt/netherpanel
```

---

## 📝 4. Setup the Backend (Server)

1.  **Upload Backend Files**:
    *   Make sure `agent.js`, `panel-server.js`, and `package.json` are inside `/opt/netherpanel/backend`.

2.  **Install Dependencies**:
    ```bash
    cd /opt/netherpanel/backend
    npm install
    ```

3.  **Create the Configuration File (.env)**:
    *   **IMPORTANT**: This file holds your passwords.
    *   Run this command to create the file:
        ```bash
        nano .env
        ```
    *   **Copy and Paste** the block below into the file:

    ```env
    # --- BACKEND SETTINGS ---
    PORT=8080
    # CHANGE THIS to a random secret code!
    JWT_SECRET=MySuperSecretKey_ChangeMe
    
    # Login Credentials
    ADMIN_USER=admin
    ADMIN_PASS=securepassword
    
    # The systemd service name for your Minecraft server
    SYSTEMD_SERVICE=mcserver

    # --- AGENT SETTINGS ---
    PANEL_WS_URL=ws://localhost:8080/agent
    
    # Path to your Minecraft Log file
    LOG_FILE=/root/mcserver/logs/latest.log
    
    # RCON Settings (Must match server.properties)
    RCON_HOST=127.0.0.1
    RCON_PORT=25575
    RCON_PASSWORD=New@2020
    ```
    *   Save and Exit: Press `Ctrl+O`, then `Enter`, then `Ctrl+X`.

---

## 🎨 5. Setup the Frontend (Website)

1.  **Upload Frontend Files**:
    *   Ensure all frontend files (src folder, index.html, vite.config.ts, etc.) are in `/opt/netherpanel/frontend`.

2.  **Build the Website (CRITICAL)**:
    If you skip this, you will see a blank screen!
    ```bash
    cd /opt/netherpanel/frontend
    npm install
    npm run build
    ```
    *(Verify that a `dist` folder was created).*

---

## 🚀 6. Start Everything

We use PM2 to start the backend and agent.

1.  **Create the startup file**:
    ```bash
    cd /opt/netherpanel
    nano ecosystem.config.js
    ```
2.  **Paste this content**:
    ```javascript
    module.exports = {
      apps: [
        {
          name: "nether-backend",
          script: "panel-server.js",
          cwd: "./backend",
          env: { NODE_ENV: "production" }
        },
        {
          name: "nether-agent",
          script: "agent.js",
          cwd: "./backend",
          env: { NODE_ENV: "production" }
        }
      ]
    };
    ```
3.  **Start the apps**:
    ```bash
    pm2 start ecosystem.config.js
    pm2 save
    pm2 startup
    ```
    *(If `pm2 startup` gives you a command to run, copy and run it).*

---

## 🌐 7. Make it Public (Nginx Proxy)

This allows you to access the panel on port 80 (standard web port) instead of 8080.

1.  **Create Nginx Config**:
    ```bash
    nano /etc/nginx/sites-available/netherpanel
    ```
2.  **Paste Config** (Replace `your_server_ip` with your actual IP):
    ```nginx
    server {
        listen 80;
        server_name your_server_ip;  # Or your domain.com

        location / {
            proxy_pass http://localhost:8080;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection "upgrade";
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
        }
    }
    ```
3.  **Activate it**:
    ```bash
    ln -s /etc/nginx/sites-available/netherpanel /etc/nginx/sites-enabled/
    rm /etc/nginx/sites-enabled/default
    systemctl restart nginx
    ```

---

## ✅ Done!

Go to `http://your_server_ip` in your browser.
*   **Username**: admin
*   **Password**: securepassword (or whatever you set in `.env`)

---

## ❓ Troubleshooting

*   **Blank Screen / "Frontend Not Found"?**
    *   You forgot to run `npm run build` inside the `/opt/netherpanel/frontend` folder.
    *   We fixed the build scripts, so try running it again:
        ```bash
        cd /opt/netherpanel/frontend
        rm -rf dist
        npm run build
        pm2 restart nether-backend
        ```
*   **Console is empty?**
    *   Check your `.env` file: `nano /opt/netherpanel/backend/.env`.
    *   Make sure `LOG_FILE` points exactly to where your Minecraft `latest.log` is.
*   **Start/Stop buttons fail?**
    *   The panel runs as `root` (via PM2). Ensure your Minecraft server service (`mcserver`) exists.
    *   Test manually: `systemctl status mcserver`.
*   **Cannot connect?**
    *   Check firewall: `ufw allow 80` and `ufw allow 25565`.
    *   Do NOT open port 8080 or 25575 to the public.