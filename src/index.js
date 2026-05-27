const express = require('express');
const morgan = require('morgan');
const cors = require('cors');
const path = require('path');
const axios = require('axios');
const { EthMainnet } = require('./config/constant');
const { ethers } = require('ethers');

require('dotenv').config();

const app = express();
const PORT = parseInt(process.env.PORT, 10) || 3000;

// ─── USDT Contract Config ────────────────────────────────────────────────────
const USDT_ADDRESS = '0xdAC17F958D2ee523a2206206994597C13D831ec7'; // Ethereum Mainnet
const USDT_ABI = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function totalSupply() view returns (uint256)',
  'function balanceOf(address) view returns (uint256)',
];
// Public Ethereum RPC — no API key required
const RPC_URL = 'https://ethereum-rpc.publicnode.com';
// ─────────────────────────────────────────────────────────────────────────────


(async () => {
    console.log(`Starting server on http://localhost:${PORT}`);

    // Middleware
    app.use(cors({ origin: `http://localhost:${PORT}` }));
    app.use(express.json());
    app.use(morgan('dev'));

    // Routes
    app.use('/api/items', require('./routes/items'));
    app.use('/api/stats', require('./routes/stats'));

    app.get('/api/contract/usdt', async (req, res) => {
    try {
      const provider = new ethers.JsonRpcProvider(RPC_URL);
      const contract = new ethers.Contract(USDT_ADDRESS, USDT_ABI, provider);

      // Parallel RPC calls — faster than sequential awaits
      const [name, symbol, decimals, rawSupply, rawSelfBalance] = await Promise.all([
        contract.name(),
        contract.symbol(),
        contract.decimals(),
        contract.totalSupply(),
        contract.balanceOf(USDT_ADDRESS), // contract's own balance (always 0, just for demo)
      ]);

      // Optional: fetch balance of a wallet passed as ?address=0x...
      let walletBalance = null;
      const { address } = req.query;
      if (address) {
        if (!ethers.isAddress(address)) {
          return res.status(400).json({ error: 'Invalid Ethereum address in ?address param' });
        }
        const rawWalletBal = await contract.balanceOf(address);
        walletBalance = ethers.formatUnits(rawWalletBal, decimals);
      }

      const payload = {
        contract: USDT_ADDRESS,
        network: 'Ethereum Mainnet',
        name,
        symbol,
        decimals: Number(decimals),
        totalSupply: ethers.formatUnits(rawSupply, decimals),
        contractSelfBalance: ethers.formatUnits(rawSelfBalance, decimals),
        walletBalance,          // null unless ?address= is provided
        fetchedAt: new Date().toISOString(),
      };

      // ✅ Print to console as required
      console.log('\n========== USDT Contract Data ==========');
      console.table({
        Name:             payload.name,
        Symbol:           payload.symbol,
        Decimals:         payload.decimals,
        'Total Supply':   `${Number(payload.totalSupply).toLocaleString()} USDT`,
        'Wallet Balance': walletBalance ? `${walletBalance} USDT` : 'N/A',
        'Fetched At':     payload.fetchedAt,
      });
      console.log('=========================================\n');

      res.json(payload);
    } catch (err) {
      console.error('[/api/contract/usdt] Error:', err.message);
      res.status(500).json({ error: 'Failed to fetch contract data', details: err.message });
    }
  });

    require('./config/dbHandler.js').connect();

    /**
     * @route    [HTTP_METHOD] /api/endpoint
     * @desc     [Short summary of what this endpoint does, e.g., Reads or sets value in smart contract]
     * @author   [Your Name]
     * @access   [public/private/auth-required]
     * @param    {Request}  req  - Express request object. [Describe relevant body/query/params fields]
     * @param    {Response} res  - Express response object.
     * @returns  {JSON}          [Describe the JSON structure returned]
     * @throws   [Error conditions, e.g., 400 on invalid input, 500 on contract failure]
     *
     * @example
     * // Example request
     * curl -X POST http://localhost:3001/contract/value -H "Content-Type: application/json" -d '{"value": 42}'
     *
     * // Example response
     * {
     *   "message": "Value updated",
     *   "txHash": "0x..."
     * }
     */

    // Serve static files in production
    if (process.env.NODE_ENV === 'production') {
        app.use(express.static('client/build'));
        app.get('*', (req, res) => {
            res.sendFile(path.resolve(__dirname, 'client', 'build', 'index.html'));
        });
    }

    // Start server
    const server = app.listen(PORT, () => {
        console.log(`Backend running on http://localhost:${PORT}`);
    });

    server.on('error', err => {
        console.error('Server error:', err);
        process.exit(1);
    });
})();