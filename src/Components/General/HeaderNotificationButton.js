import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';
import { getUnreadCount } from '../../utils/notificationService';

const DEFAULT_ICON_COLOR = theme.colors.textDark || '#1A1A1A';

/**
 * Shared circular header icon button matching the UserApp header action design.
 */
export const HeaderIconButton = ({
    iconName,
    iconSize = 22,
    iconColor = DEFAULT_ICON_COLOR,
    onPress,
    accessibilityLabel,
    style,
    children,
}) => (
    <TouchableOpacity
        style={[headerIconStyles.headerIconButton, style]}
        onPress={onPress}
        activeOpacity={0.7}
        accessibilityLabel={accessibilityLabel}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    >
        <MaterialIcons name={iconName} size={iconSize} color={iconColor} />
        {children}
    </TouchableOpacity>
);

/**
 * Shared header notification bell button with live unread count badge.
 * Used across all employee role Home screen headers.
 */
const HeaderNotificationButton = ({ style, iconColor = DEFAULT_ICON_COLOR, iconSize = 22 }) => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const [unreadCount, setUnreadCount] = useState(0);

    const syncUnreadCount = useCallback(async () => {
        const count = await getUnreadCount({ forceRefresh: true });
        setUnreadCount(count);
    }, []);

    useFocusEffect(
        useCallback(() => {
            syncUnreadCount();
        }, [syncUnreadCount])
    );

    useEffect(() => {
        if (!global.eventEmitter) return undefined;

        const subscription = global.eventEmitter.addListener('notificationsUpdated', ({ unreadCount: nextCount }) => {
            if (typeof nextCount === 'number') {
                setUnreadCount(nextCount);
            }
        });

        return () => subscription.remove();
    }, []);

    return (
        <HeaderIconButton
            iconName="notifications-none"
            iconSize={iconSize}
            iconColor={iconColor}
            onPress={() => navigation.navigate('Notifications')}
            accessibilityLabel={getTranslation('notifications')}
            style={[headerIconStyles.notificationHeaderButton, style]}
        >
            {unreadCount > 0 && (
                <View style={headerIconStyles.badge}>
                    <Text style={headerIconStyles.badgeText}>
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </Text>
                </View>
            )}
        </HeaderIconButton>
    );
};

export const headerIconStyles = StyleSheet.create({
    headerRightContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginRight: 10,
    },
    headerIconButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#F5F5F7',
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: 8,
    },
    notificationHeaderButton: {
        position: 'relative',
    },
    badge: {
        position: 'absolute',
        top: -2,
        right: -2,
        minWidth: 16,
        height: 16,
        borderRadius: 8,
        backgroundColor: theme.colors.primary,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 3,
        borderWidth: 1.5,
        borderColor: '#fff',
    },
    badgeText: {
        color: '#fff',
        fontSize: 9,
        fontWeight: 'bold',
        lineHeight: 11,
    },
});

export default HeaderNotificationButton;