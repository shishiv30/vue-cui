const formatPhone = function (phone) {
	return phone.replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3');
};
const formatCurrency = function (value) {
	let strValue = value?.toString()?.split('.');
	if (/^\d+$/.test(strValue[0])) {
		strValue[0] = strValue[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
	}
	if (strValue[1] && /^\d+$/.test(strValue[1])) {
		strValue[0] += '.' + strValue[1];
	}
	return strValue[0];
};
const formatNumber = function (value) {
	let strValue = value?.toString()?.split('.');
	if (/^\d+$/.test(strValue[0])) {
		//format 100000 to 100,000
		strValue[0] = strValue[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
	}
	return strValue[0];
};
const formatPercent = function (value) {
	return value.toFixed(2).replace(/\d(?=(\d{3})+\.)/g, '$&,') + '%';
};
const formatDate = function (date) {
	return date.toLocaleDateString();
};
const formatDateTime = function (date) {
	return date.toLocaleString();
};
const formatTime = function (date) {
	return date.toLocaleTimeString();
};
const formatSqft = function (value) {
	if (value < 20000) {
		return formatNumber(value) + ' sqft';
	} else {
		return (value / 43560).toFixed(1) + ' acres';
	}
};
// Short number, 3 significant digits: 999, 1.23K, 12.3K, 123K, 1.5M, 2B, 3T.
const formatShortNumber = function (value) {
	const num = Number(value);
	if (!Number.isFinite(num)) return value;
	const abs = Math.abs(num);
	if (abs < 1000) return String(Math.round(num));
	const units = ['K', 'M', 'B', 'T'];
	let i = Math.min(units.length, Math.floor(Math.log10(abs) / 3));
	let scaled = num / 1000 ** i;
	// 999.9K rounds up to 1000K: step to the next unit
	if (Math.abs(Number(scaled.toPrecision(3))) >= 1000 && i < units.length) {
		i += 1;
		scaled = num / 1000 ** i;
	}
	return Number(scaled.toPrecision(3)) + units[i - 1];
};
const formatTrim = function (value) {
	if (!value) return value;
	return value.replace(/^\s+|\s+$/g, '');
};

const formatClassToStatus = function (name) {
	if (!name) return name;
	return name.split('-').reduce((acc, cur) => {
		if (!cur) {
			return acc;
		}
		return acc + cur.charAt(0).toUpperCase() + cur.slice(1);
	}, '');
};

export {
	formatTrim,
	formatPhone,
	formatCurrency,
	formatNumber,
	formatPercent,
	formatDate,
	formatDateTime,
	formatTime,
	formatSqft,
	formatShortNumber,
	formatClassToStatus,
};
