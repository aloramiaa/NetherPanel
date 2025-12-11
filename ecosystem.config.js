module.exports = {
  apps: [
    {
      name: "nether-backend",
      script: "panel-server.js",
      cwd: "./backend",
      env: {
        NODE_ENV: "production",
      }
    },
    {
      name: "nether-agent",
      script: "agent.js",
      cwd: "./backend",
      env: {
        NODE_ENV: "production",
      }
    }
  ]
};