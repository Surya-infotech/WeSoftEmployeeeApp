import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import { showToast } from '../Components/Custom/Toast';
import { useTranslation } from '../context/translation';

/** Emitted after branch currency keys are saved to AsyncStorage (menu API). */
export const BRANCH_CURRENCY_UPDATED_EVENT = 'SavoryOpsBranchCurrencyUpdated';

export const useCurrency = () => {
    const { getTranslation } = useTranslation();
    const [currencySettings, setCurrencySettings] = useState({ currencySymbol: '', currencyPosition: '', thousandSeparator: '', decimalSeparator: '', currencyDecimal: 2, });

    useEffect(() => {
        const loadCurrencySettings = async () => {
            try {
                const symbol = await AsyncStorage.getItem('selectedBranchcurrencysymbol');
                const position = await AsyncStorage.getItem('currencyposition');
                const thousand = await AsyncStorage.getItem('thousandseparator');
                const decimal = await AsyncStorage.getItem('decimalseparator');
                const decimalPlaces = await AsyncStorage.getItem('currencydecimal');

                setCurrencySettings({
                    currencySymbol: symbol || '',
                    currencyPosition: (position || 'left').toLowerCase().trim(),
                    thousandSeparator: thousand || ',',
                    decimalSeparator: decimal || '.',
                    currencyDecimal: decimalPlaces ? parseInt(decimalPlaces, 10) : 2,
                });
            } catch (error) {
                console.log("Error loading currency settings:", error);
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            }
        };

        loadCurrencySettings();
        const sub = DeviceEventEmitter.addListener(BRANCH_CURRENCY_UPDATED_EVENT, loadCurrencySettings);
        return () => sub.remove();
    }, []);

    const formatPrice = (price) => {
        if (price === null || price === undefined) {
            return '';
        }

        const { currencySymbol, currencyPosition, thousandSeparator, decimalSeparator, currencyDecimal } = currencySettings;
        const pos = (currencyPosition || 'left').toLowerCase().trim().replace(/_/g, '-');

        let formattedPrice = parseFloat(price).toFixed(currencyDecimal);
        const parts = formattedPrice.split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thousandSeparator);
        formattedPrice = parts.join(decimalSeparator);

        if (pos === 'left') return `${currencySymbol}${formattedPrice}`;
        if (pos === 'left-space') return `${currencySymbol} ${formattedPrice}`;
        if (pos === 'right-space') return `${formattedPrice} ${currencySymbol}`;
        if (pos === 'right') return `${formattedPrice}${currencySymbol}`;

        return `${currencySymbol}${formattedPrice}`;
    };

    return {
        currencySettings,
        formatPrice,
    };
};