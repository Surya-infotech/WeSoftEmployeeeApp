import { View, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import Icon from '@expo/vector-icons/Feather';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';

const SearchBar = ({ search, onSearchChange, placeholder = 'searchorders', showClearButton = true, disabled = false, customStyles = {}, searchIconColor = '#4CAF50', borderColor = '#4CAF50', backgroundColor = '#fff', placeholderTextColor = '#aaa', iconBackgroundColor = '#e8f5e9', clearButtonColor = '#4CAF50' }) => {
    const { getTranslation } = useTranslation();

    const handleClear = () => {
        onSearchChange('');
    };

    return (
        <View style={[styles.searchContainer, customStyles.container]}>
            <View style={[styles.searchWrapper, customStyles.wrapper]}>
                <View style={[
                    styles.searchInputContainer,
                    {
                        borderColor,
                        backgroundColor,
                        ...customStyles.inputContainer
                    }
                ]}>
                    <View style={[
                        styles.searchIconWrapper,
                        { backgroundColor: iconBackgroundColor },
                        customStyles.iconWrapper
                    ]}>
                        <Icon name="search" size={22} color={searchIconColor} />
                    </View>
                    <TextInput
                        style={[
                            styles.searchInput,
                            customStyles.input
                        ]}
                        placeholder={getTranslation(placeholder)}
                        placeholderTextColor={placeholderTextColor}
                        value={search}
                        onChangeText={onSearchChange}
                        returnKeyType="search"
                        clearButtonMode="while-editing"
                        editable={!disabled}
                    />
                    {showClearButton && search.length > 0 && (
                        <TouchableOpacity
                            onPress={handleClear}
                            style={[
                                styles.clearButton,
                                { backgroundColor: clearButtonColor },
                                customStyles.clearButton
                            ]}
                        >
                            <Icon name="x" size={16} color="#fff" />
                        </TouchableOpacity>
                    )}
                </View>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    searchContainer: {
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 12,
        backgroundColor: theme.colors.card || '#fff',
        borderBottomLeftRadius: 20,
        borderBottomRightRadius: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    searchWrapper: {
        gap: 8,
    },
    searchInputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 16,
        borderWidth: 2,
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
});

export default SearchBar;
