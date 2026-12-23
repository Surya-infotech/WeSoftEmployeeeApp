import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';

const CashbackCheckoutCard = ({
    cashbackEnabled = false,
    walletLookup = null,
}) => {
    const { getTranslation } = useTranslation();
    const matchingRule = walletLookup?.matchingRule || null;

    if (!cashbackEnabled || !matchingRule) return null;

    return (
        <View style={styles.container}>
            <View style={styles.headerRow}>
                <MaterialIcons name="account-balance-wallet" size={18} color={theme.colors.primary} />
                <Text style={styles.title}>{getTranslation('cashback')}</Text>
            </View>
            <Text style={styles.ruleText}>
                {getTranslation('cbcashbackeligible')}: {matchingRule.title}
            </Text>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 12,
        gap: 6,
    },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    title: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
    ruleText: { fontSize: 12, color: '#15803d', fontWeight: '700' },
});

export default CashbackCheckoutCard;
