// Save file format: base64( DES-CBC( [4-byte little-endian length] + gzip(JSON) ) )
// Browsers have gzip built in, but not DES, so DES is implemented here.

const DES_KEY = Uint8Array.of(8, 3, 2, 5, 4, 9, 7, 1);
const DES_IV = Uint8Array.of(8, 4, 9, 6, 2, 3, 5, 1);

/* ---------- DES (standard tables from FIPS 46-3) ---------- */

const DES_IP = [
	58, 50, 42, 34, 26, 18, 10, 2, 60, 52, 44, 36, 28, 20, 12, 4, 62, 54, 46, 38, 30, 22, 14, 6, 64, 56, 48, 40, 32, 24, 16, 8,
	57, 49, 41, 33, 25, 17, 9, 1, 59, 51, 43, 35, 27, 19, 11, 3, 61, 53, 45, 37, 29, 21, 13, 5, 63, 55, 47, 39, 31, 23, 15, 7,
];
const DES_FP = DES_IP.map((_, i) => DES_IP.indexOf(i + 1) + 1);
const DES_E = [
	32, 1, 2, 3, 4, 5, 4, 5, 6, 7, 8, 9, 8, 9, 10, 11, 12, 13, 12, 13, 14, 15, 16, 17,
	16, 17, 18, 19, 20, 21, 20, 21, 22, 23, 24, 25, 24, 25, 26, 27, 28, 29, 28, 29, 30, 31, 32, 1,
];
const DES_P = [16, 7, 20, 21, 29, 12, 28, 17, 1, 15, 23, 26, 5, 18, 31, 10, 2, 8, 24, 14, 32, 27, 3, 9, 19, 13, 30, 6, 22, 11, 4, 25];
const DES_PC1 = [
	57, 49, 41, 33, 25, 17, 9, 1, 58, 50, 42, 34, 26, 18, 10, 2, 59, 51, 43, 35, 27, 19, 11, 3, 60, 52, 44, 36,
	63, 55, 47, 39, 31, 23, 15, 7, 62, 54, 46, 38, 30, 22, 14, 6, 61, 53, 45, 37, 29, 21, 13, 5, 28, 20, 12, 4,
];
const DES_PC2 = [
	14, 17, 11, 24, 1, 5, 3, 28, 15, 6, 21, 10, 23, 19, 12, 4, 26, 8, 16, 7, 27, 20, 13, 2,
	41, 52, 31, 37, 47, 55, 30, 40, 51, 45, 33, 48, 44, 49, 39, 56, 34, 53, 46, 42, 50, 36, 29, 32,
];
const DES_SHIFTS = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];
const DES_S = [
	'e4d12fb83a6c5907' + '0f74e2d1a6cb9538' + '41e8d62bfc973a50' + 'fc8249175b3ea06d',
	'f18e6b34972dc05a' + '3d47f28ec01a69b5' + '0e7ba4d158c6932f' + 'd8a13f42b67c05e9',
	'a09e63f51dc7b428' + 'd709346a285ecbf1' + 'd6498f30b12c5ae7' + '1ad069874fe3b52c',
	'7de3069a1285bc4f' + 'd8b56f03472c1ae9' + 'a690cb7df13e5284' + '3f06a1d8945bc72e',
	'2c417ab6853fd0e9' + 'eb2c47d150fa3986' + '421bad78f9c5630e' + 'b8c71e2d6f09a453',
	'c1af92680d34e75b' + 'af427c9561de0b38' + '9ef528c3704a1db6' + '432c95fabe17608d',
	'4b2ef08d3c975a61' + 'd0b7491ae35c2f86' + '14bdc37eaf680592' + '6bd814a7950fe23c',
	'd2846fb1a93e50c7' + '1fd8a374c56b0e92' + '7b419ce206adf358' + '21e74a8dfc90356b',
].map(s => [...s].map(c => parseInt(c, 16)));

const permute = (bits, table) => Uint8Array.from(table, position => bits[position - 1]);

function toBits(bytes) {
	const bits = new Uint8Array(bytes.length * 8);
	for (let i = 0; i < bits.length; i++) bits[i] = (bytes[i >> 3] >> (7 - (i & 7))) & 1;
	return bits;
}

function toBytes(bits) {
	const bytes = new Uint8Array(bits.length / 8);
	for (let i = 0; i < bits.length; i++) bytes[i >> 3] |= bits[i] << (7 - (i & 7));
	return bytes;
}

function desSubkeys(key) {
	const cd = permute(toBits(key), DES_PC1);
	let c = [...cd.slice(0, 28)];
	let d = [...cd.slice(28)];
	return DES_SHIFTS.map(n => {
		c = [...c.slice(n), ...c.slice(0, n)];
		d = [...d.slice(n), ...d.slice(0, n)];
		return permute([...c, ...d], DES_PC2);
	});
}

function desBlock(block, subkeys) {
	const bits = permute(toBits(block), DES_IP);
	let left = bits.slice(0, 32);
	let right = bits.slice(32);
	const substituted = new Uint8Array(32);
	for (const subkey of subkeys) {
		const e = permute(right, DES_E);
		for (let i = 0; i < 48; i++) e[i] ^= subkey[i];
		for (let box = 0; box < 8; box++) {
			const o = box * 6;
			const row = (e[o] << 1) | e[o + 5];
			const column = (e[o + 1] << 3) | (e[o + 2] << 2) | (e[o + 3] << 1) | e[o + 4];
			const value = DES_S[box][row * 16 + column];
			for (let i = 0; i < 4; i++) substituted[box * 4 + i] = (value >> (3 - i)) & 1;
		}
		const next = permute(substituted, DES_P);
		for (let i = 0; i < 32; i++) next[i] ^= left[i];
		left = right;
		right = next;
	}
	const joined = new Uint8Array(64);
	joined.set(right);
	joined.set(left, 32);
	return toBytes(permute(joined, DES_FP));
}

function desEncrypt(data) {
	const subkeys = desSubkeys(DES_KEY);
	const padding = 8 - (data.length % 8);
	const out = new Uint8Array(data.length + padding).fill(padding);
	out.set(data);
	let previous = DES_IV;
	for (let i = 0; i < out.length; i += 8) {
		previous = desBlock(out.subarray(i, i + 8).map((byte, j) => byte ^ previous[j]), subkeys);
		out.set(previous, i);
	}
	return out;
}

function desDecrypt(data) {
	if (!data.length || data.length % 8) throw new Error('Not a save file');
	const subkeys = desSubkeys(DES_KEY).reverse();
	const out = new Uint8Array(data.length);
	let previous = DES_IV;
	for (let i = 0; i < data.length; i += 8) {
		const block = data.subarray(i, i + 8);
		out.set(desBlock(block, subkeys).map((byte, j) => byte ^ previous[j]), i);
		previous = block;
	}
	const padding = out[out.length - 1];
	if (padding < 1 || padding > 8) throw new Error('Not a save file');
	return out.subarray(0, out.length - padding);
}

/* ---------- gzip and the save format ---------- */

async function transformBytes(bytes, transform) {
	return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(transform)).arrayBuffer());
}
const gzip = bytes => transformBytes(bytes, new CompressionStream('gzip'));
const gunzip = bytes => transformBytes(bytes, new DecompressionStream('gzip'));
const deflateRaw = bytes => transformBytes(bytes, new CompressionStream('deflate-raw'));

async function encrypt(text) {
	const plain = new TextEncoder().encode(text);
	const zipped = await gzip(plain);
	const payload = new Uint8Array(4 + zipped.length);
	new DataView(payload.buffer).setUint32(0, plain.length, true);
	payload.set(zipped, 4);
	let binary = '';
	for (const byte of desEncrypt(payload)) binary += String.fromCharCode(byte);
	return btoa(binary);
}

async function decrypt(base64) {
	const payload = desDecrypt(Uint8Array.from(atob(base64.trim()), c => c.charCodeAt(0)));
	const isZipped = payload[4] === 0x1f && payload[5] === 0x8b;
	return new TextDecoder().decode(isZipped ? await gunzip(payload.subarray(4)) : payload);
}
