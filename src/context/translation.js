import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import nl from '../Translations/Dutch';
import en from '../Translations/English';
import fr from '../Translations/French';
import de from '../Translations/German';
import el from '../Translations/Greek';
import it from '../Translations/Italian';
import ru from '../Translations/Russian';
import es from '../Translations/Spanish';
import pt from '../Translations/Portuguese';
import pl from '../Translations/Polish';
import ar from '../Translations/Arabic';
import az from '../Translations/Azerbaijani';
import zhCN from '../Translations/ChineseS';
import zhTW from '../Translations/ChineseT';
import fa from '../Translations/Farsi';
import et from '../Translations/Estonian';
import ptBR from '../Translations/PortugueseBrazil';
import tr from '../Translations/Turkish';
import ro from '../Translations/Romanian';

const translations = { en, es, fr, de, nl, el, it, ru, pt, pl, ar, az, 'zh-CN': zhCN, 'zh-TW': zhTW, fa, et, 'pt-BR': ptBR, tr, ro };

const lowerTranslations = Object.fromEntries(
    Object.entries(translations).map(([loc, dict]) => [
        loc,
        Object.fromEntries(Object.entries(dict).map(([k, v]) => [k.toLowerCase(), v])),
    ])
);

export const translateForLocale = (locale, key, params = {}) => {
    if (!key) return '';
    const activeLocale = translations[locale] ? locale : 'en';
    const lowerKey = typeof key === 'string' ? key.toLowerCase() : '';
    const translation = translations[activeLocale]?.[key]
        ?? (lowerKey ? lowerTranslations[activeLocale]?.[lowerKey] : undefined)
        ?? translations['en']?.[key]
        ?? (lowerKey ? lowerTranslations['en']?.[lowerKey] : undefined);

    if (!translation) {
        console.log(`Translation key "${key}" not found in locale "${activeLocale}"`);
        return typeof key === 'string' ? key : (key?.name || key?.en || JSON.stringify(key) || '');
    }
    let translatedText = String(translation);
    for (const paramKey in params) {
        const placeholder = new RegExp(`\\$\\{${paramKey}\\}`, 'g');
        translatedText = translatedText.replace(placeholder, params[paramKey]);
    }
    return translatedText;
};

export const LANGUAGE_CODE_STORAGE_KEY = 'wesoftemployeelanguagecode';
export const LANGUAGE_NAME_STORAGE_KEY = 'wesoftemployeelanguage';

// Create Translation Context
const TranslationContext = createContext();

export const TranslationProvider = ({ children }) => {
    const [currentLocale, setCurrentLocale] = useState('en');

    useEffect(() => {
        loadStoredLocale();
    }, []);

    const loadStoredLocale = async () => {
        try {
            const storedLanguageCode = await AsyncStorage.getItem(LANGUAGE_CODE_STORAGE_KEY);
            if (storedLanguageCode && translations[storedLanguageCode]) {
                setCurrentLocale(storedLanguageCode);
            }
        } catch (error) {
            console.log('Error loading stored language:', error);
        }
    };

    const setAppLocale = useCallback(async (locale) => {
        if (translations[locale]) {
            setCurrentLocale(locale);
            await AsyncStorage.setItem(LANGUAGE_CODE_STORAGE_KEY, locale);
        } else {
            console.log(`Locale "${locale}" not supported.`);
        }
    }, []);

    const getTranslation = useCallback(
        (key, params = {}) => translateForLocale(currentLocale, key, params),
        [currentLocale]
    );

    const contextValue = useMemo(() => ({
        currentLocale,
        setAppLocale,
        getTranslation
    }), [currentLocale, setAppLocale, getTranslation]);

    return (
        <TranslationContext.Provider value={contextValue}>
            {children}
        </TranslationContext.Provider>
    );
};

export const useTranslation = () => {
    const context = useContext(TranslationContext);
    if (!context) {
        return {
            currentLocale: 'en',
            setAppLocale: () => { },
            getTranslation: (key, params = {}) => translateForLocale('en', key, params),
        };
    }
    return context;
};