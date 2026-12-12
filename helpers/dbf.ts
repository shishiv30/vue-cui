// Pure: reads a dBase (.dbf) table from bytes. Used for the NCES EDGE private school geocodes.

export type DbfRow = Record<string, string>;

/** All live (not deleted) records, every field as a trimmed string. */
export function parseDbf(buf: Uint8Array): DbfRow[] {
	const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
	const count = view.getUint32(4, true);
	const headerLen = view.getUint16(8, true);
	const recordLen = view.getUint16(10, true);
	const fields: { name: string; len: number }[] = [];
	for (let i = 32; buf[i] !== 0x0d && i < headerLen; i += 32) {
		const raw = buf.subarray(i, i + 11);
		const end = raw.indexOf(0);
		fields.push({
			name: new TextDecoder('latin1').decode(raw.subarray(0, end < 0 ? 11 : end)),
			len: buf[i + 16],
		});
	}
	const text = new TextDecoder('latin1');
	const rows: DbfRow[] = [];
	for (let n = 0; n < count; n++) {
		const start = headerLen + n * recordLen;
		if (buf[start] === 0x2a) continue; // deleted
		const row: DbfRow = {};
		let pos = start + 1;
		for (const f of fields) {
			row[f.name] = text.decode(buf.subarray(pos, pos + f.len)).trim();
			pos += f.len;
		}
		rows.push(row);
	}
	return rows;
}
