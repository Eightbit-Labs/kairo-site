const express = require('express');
const db = require('../db');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const positions = await db.getAllPositions();
    res.json({ positions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
