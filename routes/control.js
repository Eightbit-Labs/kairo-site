const express = require('express');
const db = require('../db');

const router = express.Router();

let agentRef = null;

function setAgent(agent) {
  agentRef = agent;
}

router.get('/status', async (req, res) => {
  try {
    const status = agentRef ? agentRef.getStatus() : { status: 'not_started' };
    const portfolioHistory = await db.getPortfolioHistory({ limit: 1 });
    const riskEvents = await db.getRiskEvents({ limit: 10 });
    res.json({ ...status, latestPortfolio: portfolioHistory[0] || null, recentRiskEvents: riskEvents });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/control', async (req, res) => {
  if (!agentRef) return res.status(503).json({ error: 'Agent not running in this process. Start it with: node agent.js' });
  const { action } = req.body;
  if (!action) return res.status(400).json({ error: 'Missing action' });

  try {
    if (action === 'pause') {
      agentRef.pause();
      res.json({ success: true, status: agentRef.getStatus() });
    } else if (action === 'resume') {
      agentRef.resume();
      res.json({ success: true, status: agentRef.getStatus() });
    } else if (action === 'force_cycle') {
      res.json({ success: true, message: 'Cycle triggered' });
      agentRef.runCycle({ force: true }).catch(err => console.error('[force_cycle]', err));
    } else {
      res.status(400).json({ error: `Unknown action: ${action}` });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/portfolio', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 500, 2000);
    const history = await db.getPortfolioHistory({ limit });
    const startingCash = parseFloat(process.env.STARTING_CASH) || 10000;
    res.json({ history, startingCash });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/risk-events', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 50, 200);
    const events = await db.getRiskEvents({ limit });
    res.json({ events });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
module.exports.setAgent = setAgent;
