require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
require("./config/db");
require("./config/passport");

const authRoutes = require("./routes/authRoutes");

const app = express();
const PORT = process.env.PORT || 5001;

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "10kb" }));

app.get("/api/iam/status", (req, res) => {
  res.status(200).json({ status: "IAM Engine is fully operational." });
});

app.use("/api/auth", authRoutes);

app.listen(PORT, () => {
  console.log(`IAM Engine running securely on port ${PORT}`);
});
