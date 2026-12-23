export const formatPrice = (price, currencySymbol, currencyPosition, thousandSeparator, decimalSeparator, currencyDecimal) => {
    if (price === null || price === undefined) {
        return '';
    }

    const num = parseFloat(price);
    if (isNaN(num)) {
        return '';
    }

    const symbol = currencySymbol !== undefined && currencySymbol !== null ? String(currencySymbol) : '';
    const position = currencyPosition || 'left';
    const thousand = thousandSeparator !== undefined && thousandSeparator !== null ? String(thousandSeparator) : ',';
    const decimal = decimalSeparator !== undefined && decimalSeparator !== null ? String(decimalSeparator) : '.';
    const parsedDecimals = currencyDecimal !== undefined && currencyDecimal !== null ? parseInt(currencyDecimal, 10) : 2;
    const decimalPlaces = isNaN(parsedDecimals) || parsedDecimals < 0 ? 2 : parsedDecimals;

    let formattedPrice = num.toFixed(decimalPlaces);
    const parts = formattedPrice.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thousand);
    formattedPrice = parts.join(decimal);

    if (position === 'left') return `${symbol}${formattedPrice}`;
    else if (position === 'left-space') return `${symbol} ${formattedPrice}`;
    else if (position === 'right-space') return `${formattedPrice} ${symbol}`;
    else if (position === 'right') return `${formattedPrice}${symbol}`;

    return formattedPrice;
};