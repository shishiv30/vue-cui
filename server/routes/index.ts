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

const router = Router();
registerSitemap(router);
router.use('/api/geo-canvas/feedback', geoCanvasFeedbackRouter);
router.use('/api/admin', adminGeoCanvasRouter);
router.use('/api/workflow', workflowRouter);
router.use('/api/track', trackRouter);
router.use('/api/value', valueRouter);
router.use('/api', accountRouter);
router.use('/api', apiRouter);
router.use('/api/soa', apiSoaRouter);

export default router;
