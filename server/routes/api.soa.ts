// @ts-nocheck
import express from 'express';
import apiSoaProperty from './api.soa.property.js';

const router = express.Router();
router.use(express.json());

// Named routes only. No catch-all proxy: it would expose the server's SOA key to any caller.
router.use('/property', apiSoaProperty);

export default router;
