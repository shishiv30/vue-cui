// @ts-nocheck
import swaggerJsdoc from 'swagger-jsdoc';
import config from './config.js';

const options = {
	definition: {
		openapi: '3.0.0', // Specify OpenAPI version
		info: {
			title: 'Node.js REST API', // Title for your API
			version: '1.0.0', // Version of your API
			description: 'API documentation for my Node.js application', // Description of the API
		},
		servers: [
			{
				url: `${config.appHost}/api`, // Dynamic URL based on config
			},
		],
	},
	apis: [
		'./server/routes/api.ts',
		'./server/routes/api.soa.ts',
		'./server/routes/api.soa.property.ts',
		'./server/routes/api.workflow.ts',
		'./server/routes/api.account.ts',
		'./server/routes/api.track.ts',
		'./server/routes/api.value.ts',
		'./server/routes/api.rates.ts',
		'./server/routes/api.home.ts',
		'./server/routes/api.lead.ts',
		'./server/routes/api.saved.ts',
	], // Path from root
};

const swaggerSpec = swaggerJsdoc(options);

export default swaggerSpec;
