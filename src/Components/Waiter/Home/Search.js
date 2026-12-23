import { useNavigation } from '@react-navigation/native';
import { useEffect, useLayoutEffect, useState } from 'react';
import { FlatList, Image, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from '@expo/vector-icons/Feather';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';

const MenuSearchTab = ({ menuItems, searchText }) => {
    const [uniqueMenuNames, setUniqueMenuNames] = useState([]);
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();

    useEffect(() => {
        const filtered = menuItems.filter(item =>
            item.menuDetails?.menuname?.toLowerCase().includes(searchText.toLowerCase())
        );

        const menuMap = new Map();
        filtered.forEach(item => {
            if (item.menuDetails?.menuname) {
                if (!menuMap.has(item.menuDetails.menuname)) {
                    menuMap.set(item.menuDetails.menuname, {
                        name: item.menuDetails.menuname,
                        imageUrl: item.menuDetails.imageUrl || null,
                    });
                }
            }
        });
        setUniqueMenuNames(Array.from(menuMap.values()));
    }, [menuItems, searchText]);

    const handleMenuNamePress = (menuName) => {
        const filteredItems = menuItems.filter(item => item.menuDetails?.menuname === menuName);
        navigation.navigate('MenuList', { menuName: menuName, items: filteredItems });
    };

    const renderEmptyComponent = () => (
        <View style={styles.emptyContainer}>
            <View style={styles.emptyIconWrapper}>
                <MaterialIcons name="restaurant-menu" size={50} color="#999" />
            </View>
            <Text style={styles.emptyText}>{getTranslation("nomenufound")}</Text>
            <Text style={styles.emptySubText}>{getTranslation("trysearchingdifferentkeyword")}</Text>
        </View>
    );

    return (
        <View style={styles.tabContainer}>
            <FlatList
                data={uniqueMenuNames}
                keyExtractor={(item) => item.name}
                renderItem={({ item }) => (
                    <View style={styles.listItemContainer}>
                        <TouchableOpacity onPress={() => handleMenuNamePress(item.name)} activeOpacity={0.7}>
                            <View style={styles.itemContentRow}>
                                {item.imageUrl ? (
                                    <Image source={{ uri: item.imageUrl }} style={styles.menuImage} />
                                ) : (
                                    <View style={styles.placeholderImage}>
                                        <MaterialIcons name="restaurant-menu" size={24} color="#999" />
                                    </View>
                                )}
                                <Text style={styles.listItem} numberOfLines={2}>{item.name}</Text>
                                <MaterialIcons name="arrow-forward-ios" size={16} color="#ccc" />
                            </View>
                        </TouchableOpacity>
                    </View>
                )}
                ListEmptyComponent={renderEmptyComponent}
                contentContainerStyle={uniqueMenuNames.length === 0 ? styles.emptyListContainer : styles.listContentContainer}
                showsVerticalScrollIndicator={false}
                ItemSeparatorComponent={() => <View style={styles.separator} />}
            />
        </View>
    );
};

const ItemSearchTab = ({ menuItems, searchText }) => {
    const [uniqueItems, setUniqueItems] = useState([]);
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();

    useEffect(() => {
        const q = searchText.trim().toLowerCase();
        const filtered = menuItems.filter(item => {
            if (!q) return true;
            const nameMatch = item.name?.toLowerCase().includes(q);
            const skuMatch = String(item.sku || '').toLowerCase().includes(q);
            const barcodeMatch = String(item.barcode || '').toLowerCase().includes(q);
            const secMatch = Array.isArray(item.secondaryBarcodes) && item.secondaryBarcodes.some(
                (s) => String(s?.code || '').toLowerCase().includes(q)
            );
            return nameMatch || skuMatch || barcodeMatch || secMatch;
        });

        const itemMap = new Map();
        filtered.forEach(item => {
            if (item.name && !itemMap.has(item.name)) {
                itemMap.set(item.name, {
                    id: item.id,
                    name: item.name,
                    imageUrl: item.image || null,
                });
            }
        });
        setUniqueItems(Array.from(itemMap.values()));
    }, [menuItems, searchText]);

    const handleItemNamePress = (itemId) => navigation.navigate('ItemDetails', { itemId: itemId });

    const renderEmptyComponent = () => (
        <View style={styles.emptyContainer}>
            <View style={styles.emptyIconWrapper}>
                <MaterialIcons name="fastfood" size={50} color="#999" />
            </View>
            <Text style={styles.emptyText}>{getTranslation("noitemfound")}</Text>
            <Text style={styles.emptySubText}>{getTranslation("trysearchingdifferentkeyword")}</Text>
        </View>
    );

    return (
        <View style={styles.tabContainer}>
            <FlatList
                data={uniqueItems}
                keyExtractor={(item) => item.id ? item.id.toString() : item.name}
                renderItem={({ item }) => {
                    return (
                        <View style={styles.listItemContainer}>
                            {item.id !== null ? (
                                <TouchableOpacity onPress={() => handleItemNamePress(item.id)} activeOpacity={0.7}>
                                    <View style={styles.itemContentRow}>
                                        {item.imageUrl ? (
                                            <Image source={{ uri: item.imageUrl }} style={styles.itemImage} />
                                        ) : (
                                            <View style={styles.placeholderImage}>
                                                <MaterialIcons name="fastfood" size={24} color="#999" />
                                            </View>
                                        )}
                                        <Text style={styles.listItem} numberOfLines={2}>{item.name}</Text>
                                        <MaterialIcons name="arrow-forward-ios" size={16} color="#ccc" />
                                    </View>
                                </TouchableOpacity>
                            ) : (
                                <View style={styles.itemContentRow}>
                                    <View style={styles.placeholderImage}>
                                        <MaterialIcons name="fastfood" size={24} color="#999" />
                                    </View>
                                    <Text style={styles.listItem} numberOfLines={2}>{item.name}</Text>
                                </View>
                            )}
                        </View>
                    );
                }}
                ListEmptyComponent={renderEmptyComponent}
                contentContainerStyle={uniqueItems.length === 0 ? styles.emptyListContainer : styles.listContentContainer}
                showsVerticalScrollIndicator={false}
                ItemSeparatorComponent={() => <View style={styles.separator} />}
            />
        </View>
    );
};

const SearchScreen = ({ route, navigation }) => {
    const [searchText, setSearchText] = useState('');
    const [activeTab, setActiveTab] = useState('menus');
    const { menuItems } = route.params;
    const { getTranslation } = useTranslation();

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('search'),
            headerTitleAlign: "left",
            headerBackVisible: false,
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation]);

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <View style={styles.searchContainer}>
                    <View style={styles.searchInputContainer}>
                        <View style={styles.searchIconWrapper}>
                            <Icon name="search" size={22} color="#4CAF50" />
                        </View>
                        <TextInput
                            style={styles.searchInput}
                            placeholder={getTranslation('searchmenunameoritemname')}
                            placeholderTextColor="#aaa"
                            value={searchText}
                            onChangeText={setSearchText}
                            returnKeyType="search"
                            clearButtonMode="while-editing"
                        />
                        {searchText.length > 0 && (
                            <TouchableOpacity onPress={() => setSearchText('')} style={styles.clearButton}>
                                <Icon name="x" size={16} color="#fff" />
                            </TouchableOpacity>
                        )}
                    </View>

                    <View style={styles.customTabBar}>
                        <TouchableOpacity
                            style={[styles.tabButton, activeTab === 'menus' && styles.activeTabButton]}
                            onPress={() => setActiveTab('menus')}
                            activeOpacity={0.7}
                        >
                            <MaterialIcons
                                name="restaurant-menu"
                                size={20}
                                color={activeTab === 'menus' ? '#4CAF50' : '#888'}
                            />
                            <Text style={[styles.tabLabel, activeTab === 'menus' && styles.activeTabLabel]}>
                                {getTranslation("menus")}
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.tabButton, activeTab === 'items' && styles.activeTabButton]}
                            onPress={() => setActiveTab('items')}
                            activeOpacity={0.7}
                        >
                            <MaterialIcons
                                name="fastfood"
                                size={20}
                                color={activeTab === 'items' ? '#4CAF50' : '#888'}
                            />
                            <Text style={[styles.tabLabel, activeTab === 'items' && styles.activeTabLabel]}>
                                {getTranslation("items")}
                            </Text>
                        </TouchableOpacity>
                    </View>
            </View>

            <View style={styles.contentContainer}>
                {activeTab === 'menus' ? (
                    <MenuSearchTab menuItems={menuItems} searchText={searchText} />
                ) : (
                    <ItemSearchTab menuItems={menuItems} searchText={searchText} />
                )}
            </View>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    backButton: { marginRight: 8 },
    container: {
        flex: 1,
        backgroundColor: theme.colors.card,
    },
    searchContainer: {
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.lg,
        paddingBottom: theme.spacing.base,
        backgroundColor: theme.colors.card,
        borderBottomLeftRadius: theme.borderRadius.xxl,
        borderBottomRightRadius: theme.borderRadius.xxl,
        ...theme.shadows.medium,
    },
    customTabBar: {
        flexDirection: 'row',
        marginTop: theme.spacing.base,
        backgroundColor: theme.colors.backgroundGray,
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.xs,
    },
    tabButton: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.base,
        borderRadius: theme.borderRadius.base,
        gap: theme.spacing.sm,
    },
    activeTabButton: {
        backgroundColor: theme.colors.card,
        shadowColor: theme.colors.success,
        shadowOffset: {
            width: 0,
            height: 2,
        },
        shadowOpacity: 0.15,
        shadowRadius: 6,
        elevation: 3,
    },
    tabLabel: {
        fontSize: theme.fontSizes.base + 1,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textLight,
        letterSpacing: 0.3,
    },
    activeTabLabel: {
        color: theme.colors.success,
        fontWeight: theme.fontWeights.bold,
    },
    contentContainer: {
        flex: 1,
    },
    searchInputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        borderRadius: 16,
        borderWidth: 2,
        borderColor: '#4CAF50',
        paddingHorizontal: 6,
        paddingVertical: 6,
        shadowColor: '#4CAF50',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 6,
    },
    searchIconWrapper: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#e8f5e9',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 8,
    },
    searchInput: {
        flex: 1,
        fontSize: 16,
        color: '#1a1a1a',
        paddingVertical: 10,
        paddingHorizontal: 6,
        fontWeight: '600',
    },
    clearButton: {
        width: 36,
        height: 36,
        borderRadius: 12,
        backgroundColor: '#4CAF50',
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 6,
        shadowColor: '#4CAF50',
        shadowOffset: {
            width: 0,
            height: 3,
        },
        shadowOpacity: 0.4,
        shadowRadius: 6,
        elevation: 4,
    },
    separator: {
        height: 12,
    },
    tabContainer: {
        flex: 1,
        paddingTop: 18,
    },
    listItemContainer: {
        marginHorizontal: 18,
        backgroundColor: '#fff',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#e0e0e0',
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 3,
        },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        elevation: 4,
    },
    itemContentRow: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 10,
        minHeight: 70,
    },
    listItem: {
        color: '#1a1a1a',
        fontSize: 16,
        fontWeight: '700',
        flex: 1,
        lineHeight: 22,
        paddingRight: 8,
    },
    menuImage: {
        width: 55,
        height: 55,
        borderRadius: 28,
        marginRight: 14,
        resizeMode: 'cover',
        borderWidth: 2,
        borderColor: '#f0f0f0',
    },
    itemImage: {
        width: 55,
        height: 55,
        borderRadius: 28,
        marginRight: 14,
        resizeMode: 'cover',
        borderWidth: 2,
        borderColor: '#f0f0f0',
    },
    placeholderImage: {
        width: 55,
        height: 55,
        borderRadius: 28,
        backgroundColor: '#f9f9f9',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#e5e5e5',
        marginRight: 14,
    },
    emptyContainer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 24,
    },
    emptyIconWrapper: {
        width: 110,
        height: 110,
        borderRadius: 55,
        backgroundColor: '#f9f9f9',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 24,
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 2,
        },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    emptyText: {
        fontSize: 20,
        fontWeight: '700',
        color: '#2c2c2c',
        marginTop: 12,
        textAlign: 'center',
        lineHeight: 26,
    },
    emptySubText: {
        fontSize: 15,
        color: '#888',
        marginTop: 10,
        textAlign: 'center',
        lineHeight: 22,
        paddingHorizontal: 24,
        fontWeight: '400',
    },
    emptyListContainer: {
        flex: 1,
        position: 'relative',
    },
    listContentContainer: {
        flexGrow: 1,
        paddingBottom: 20,
    },
});

export default SearchScreen;