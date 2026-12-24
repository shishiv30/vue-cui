// @ts-nocheck
import { Router } from 'express';
import registerSitemap from './sitemap.js';
import apiRouter from './api.js';
import apiSoaRouter from './api.soa.js';
import geoCanvasFeedbackRouter from './api.geoCanvasFeedback.js';
import adminGeoCanvasRouter from './api.admin.geoCanvas.js';
import workflowRouter from './api.workflow.js';

const router = Router();
registerSitemap(router);
router.use('/api/geo-canvas/feedback', geoCanvasFeedbackRouter);
router.use('/api/admin', adminGeoCanvasRouter);
router.use('/api/workflow', workflowRouter);
router.use('/api', apiRouter);
router.use('/api/soa', apiSoaRouter);

export default router;
