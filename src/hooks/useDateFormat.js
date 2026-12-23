import AsyncStorage from '@react-native-async-storage/async-storage';
import moment from 'moment-timezone';
import { useCallback, useEffect, useState } from 'react';
import { showToast } from '../Components/Custom/Toast';
import { useTranslation } from '../context/translation';

export const useDateFormat = () => {
    const { getTranslation } = useTranslation();
    const [dateFormat, setDateFormat] = useState('DD/MM/YYYY');
    const [timeFormat, setTimeFormat] = useState('hh:mm A');
    const [timeZone, setTimeZone] = useState('Asia/Kolkata');

    const getFormatSettings = useCallback(async () => {
        try {
            const entries = await AsyncStorage.multiGet(['DateFormat', 'TimeFormat', 'TimeZone']);
            const map = Object.fromEntries(entries);

            if (map.DateFormat) setDateFormat(map.DateFormat);
            if (map.TimeFormat) setTimeFormat(map.TimeFormat);
            if (map.TimeZone) setTimeZone(map.TimeZone);
            else setTimeZone('Asia/Kolkata');
        } catch (error) {
            console.log("Error fetching date/time format settings:", error);
            setTimeZone('Asia/Kolkata');
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        }
    }, [getTranslation]);

    const formatOrderDate = useCallback((dateString) => {
        if (!dateString) return '';
        const combinedFormat = `${dateFormat} ${timeFormat}`;
        return moment.tz(dateString, timeZone).format(combinedFormat);
    }, [dateFormat, timeFormat, timeZone]);

    useEffect(() => {
        getFormatSettings();
    }, [getFormatSettings]);

    return { dateFormat, timeFormat, timeZone, formatOrderDate, refreshFormatSettings: getFormatSettings, };
};