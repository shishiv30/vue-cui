// @ts-nocheck
import { Router } from 'express';
import registerSitemap from './sitemap.js';
import apiRouter from './api.js';
import apiSoaRouter from './api.soa.js';
import geoCanvasFeedbackRouter from './api.geoCanvasFeedback.js';
import adminGeoCanvasRouter from './api.admin.geoCanvas.js';
import workflowRouter from './api.workflow.js';
import trackRouter from './api.track.js';
import accountRouter from './api.account.js';
import valueRouter from './api.value.js';
import ratesRouter from './api.rates.js';
import homeRouter from './api.home.js';
import leadRouter from './api.lead.js';
import savedRouter from './api.saved.js';

const router = Router();
registerSitemap(router);
router.use('/api/geo-canvas/feedback', geoCanvasFeedbackRouter);
router.use('/api/admin', adminGeoCanvasRouter);
router.use('/api/workflow', workflowRouter);
router.use('/api/track', trackRouter);
router.use('/api/value', valueRouter);
router.use('/api/rates', ratesRouter);
// `GET /api/home` itself (Home page state) is in api.ts and falls through to it.
router.use('/api/home', homeRouter);
router.use('/api/lead', leadRouter);
router.use('/api', accountRouter);
router.use('/api', savedRouter);
router.use('/api', apiRouter);
router.use('/api/soa', apiSoaRouter);

export default router;
