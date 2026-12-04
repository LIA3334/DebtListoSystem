require("dotenv").config();
const { databaseOptions } = require("./runtime");
module.exports = require("mysql2/promise").createPool(databaseOptions());
