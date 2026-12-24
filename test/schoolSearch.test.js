import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	parseSchoolQuery,
	schoolNameWords,
	searchSchoolsByName,
	searchSchoolsByArea,
	schoolHref,
	searchSchoolsByQuery,
	gradeRange,
	gradesLabel,
} from '../helpers/schoolSearch.ts';
import { emptySchool } from '../helpers/schoolSync.ts';

const row = (o) => ({
	...emptySchool(),
	state: 'TX',
	city: 'Austin',
	lat: '30.3',
	lng: '-97.7',
	...o,
});
const rows = [
	row({
		id: '11',
		name: 'Laurel Mountain Elementary School',
		level: 'elementary',
		mode: 'public',
		rating: '10',
	}),
	row({
		id: '22',
		name: 'Austin High School',
		level: 'high',
		mode: 'public',
		rating: '7',
	}),
	row({ id: '33', name: 'St Mary Academy', level: 'combined', mode: 'private' }),
	row({
		id: '44',
		name: 'Round Rock High',
		level: 'high',
		mode: 'public',
		rating: '9',
		city: 'Round Rock',
		lat: '30.51',
		lng: '-97.68',
		zip: '78664',
	}),
];
const austin = { type: 'city', name: 'Austin', state: 'TX', lat: 30.3, lng: -97.7 };

test('parse: level, mode, rating; no school words → null', () => {
	assert.deepEqual(parseSchoolQuery('top rated high schools in Austin'), {
		level: ['high'],
		minRating: 8,
	});
	assert.deepEqual(parseSchoolQuery('high rated schools'), { minRating: 8 });
	assert.deepEqual(parseSchoolQuery('private school rated 6+'), {
		mode: ['private'],
		minRating: 6,
	});
	assert.deepEqual(parseSchoolQuery('high schools in Austin'), { level: ['high'] });
	assert.equal(parseSchoolQuery('3 bed homes in Austin under 600k'), null);
});

test('search: city scope, filters, nearest or rating order, name', () => {
	assert.deepEqual(
		searchSchoolsByArea(rows, austin, {}).map((r) => r.id),
		['22', '11', '33'],
	);
	assert.deepEqual(
		searchSchoolsByArea(rows, austin, { level: ['high'] }).map((r) => r.id),
		['22', '33'],
	);
	assert.deepEqual(
		searchSchoolsByArea(rows, austin, { minRating: 8 }).map((r) => r.id),
		['11'],
	);
	const name = schoolNameWords('laurel mountain elementary austin', ['Austin']);
	assert.deepEqual(name, ['laurel', 'mountain']);
	assert.deepEqual(
		searchSchoolsByArea(rows, austin, { name }).map((r) => r.id),
		['11'],
	);
	assert.deepEqual(
		searchSchoolsByArea(
			rows,
			{ type: 'zipcode', name: '78664', state: 'TX', lat: 30.51, lng: -97.68 },
			{},
		).map((r) => r.id),
		['44'],
	);
});

test('href: by school id, else city', () => {
	assert.equal(schoolHref(rows[0]), '/property/tx/austin/11_school');
	assert.equal(schoolHref(rows[2]), '/property/tx/austin/33_school'); // private: 5 mi by id
	assert.equal(schoolHref({ ...rows[2], id: 'x' }), '/property/tx/austin'); // not a numeric id → city
	assert.equal(schoolHref({ ...rows[2], city: '' }), null);
});

test('grades: range, label, grade filter', () => {
	assert.deepEqual(gradeRange('PK, K-8'), [-1, 8]);
	assert.equal(gradesLabel('PK-5'), 'Preschool, Kindergarten, Grade 1-5');
	assert.equal(gradesLabel('6-8'), 'Grade 6-8');
	assert.equal(gradesLabel('K'), 'Kindergarten');
	assert.deepEqual(parseSchoolQuery('kindergarten near Austin').grades, [0]);
	assert.deepEqual(parseSchoolQuery('school for grade 3').grades, [3]);
	const rows = [row({ id: 'a', grades: 'PK-2' }), row({ id: 'b', grades: '3-5' })];
	assert.deepEqual(
		searchSchoolsByQuery(rows, { grades: [3] }).map((r) => r.id),
		['b'],
	);
	assert.deepEqual(
		searchSchoolsByQuery(rows, { grades: [-1] }).map((r) => r.id),
		['a'],
	);
});

test('school article: grades in dict, link keeps the root filter', async () => {
	const { mapSchoolToArticle } = await import('../helpers/article.ts');
	const s = row({ id: '4819534', city: 'AUSTIN', state: 'TX', grades: 'PK-5' });
	const a = mapSchoolToArticle(s, 'propertyStatus%5B%5D=rental');
	assert.equal(a.fields.at(-1).value, 'Preschool, Kindergarten, Grade 1-5');
	assert.match(a.href, /_school\/rentals$/);
	assert.ok(!mapSchoolToArticle(s).href.includes('?'));
});

test('schoolNameWords drops search filler (feedback: "find the property close to …")', () => {
	assert.deepEqual(
		schoolNameWords('find the property close to the Elsa England Elementary School', []),
		['elsa', 'england'],
	);
	assert.deepEqual(
		schoolNameWords('I want to buy a house nearby Elsa England Elementary School', []),
		['elsa', 'england'],
	);
});

test('schoolNameWords: the run before a school word, whatever the filler', () => {
	const cases = [
		['affordable home near Elsa England Elementary', ['elsa', 'england']],
		['quiet townhome by Laurel Mountain Elementary School in Austin', ['laurel', 'mountain']],
		['Round Rock High School', ['round', 'rock']],
		['homes zoned for Westlake High', ['westlake']],
		['Austin Montessori School', ['austin', 'montessori']],
		['public elementary near Harker', ['harker']],
		['high crime area near Harker', ['crime', 'area', 'harker']],
	];
	for (const [q, want] of cases) assert.deepEqual(schoolNameWords(q, []), want, q);
});

test('searchSchoolsByName: a stray word falls back to the best partial match', () => {
	const rows = [
		{
			id: '1',
			name: 'Elsa England Elementary',
			district_name: 'Round Rock ISD',
			level: 'elementary',
			grades: 'K-5',
			mode: 'public',
		},
		{
			id: '2',
			name: 'England Middle',
			district_name: '',
			level: 'middle',
			grades: '6-8',
			mode: 'public',
		},
	];
	assert.deepEqual(
		searchSchoolsByName(rows, { name: ['elsa', 'england'] }).map((r) => r.id),
		['1'],
	);
	assert.deepEqual(
		searchSchoolsByName(rows, { name: ['quiet', 'elsa', 'england'] }).map((r) => r.id),
		['1'],
	);
	assert.deepEqual(searchSchoolsByName(rows, { name: ['quiet', 'nothing'] }), []);
});

test('searchSchoolsByName: fuzzy only when asked, exact first', () => {
	const mk = (id, name) => ({
		id,
		name,
		district_name: '',
		level: 'elementary',
		grades: 'K-5',
		mode: 'public',
	});
	const rows = [
		mk('1', 'Elza Elementary'),
		mk('2', 'Elsa England Elementary'),
		mk('3', 'Elk Elementary'),
	];
	assert.deepEqual(
		searchSchoolsByName(rows, { name: ['elsa'] }).map((r) => r.id),
		['2'],
	);
	assert.deepEqual(
		searchSchoolsByName(rows, { name: ['elsa'], fuzzy: true }).map((r) => r.id),
		['2', '1'],
	);
});
