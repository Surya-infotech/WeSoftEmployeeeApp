import 'react-native-gesture-handler';
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { registerRootComponent } from 'expo';
import { LogBox, View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import App from './App';
import { LANGUAGE_CODE_STORAGE_KEY, translateForLocale } from './src/context/translation';

LogBox.ignoreLogs(["defaultProps will be removed from function components"]);

let globalErrorListener = null;
let initialCaughtError = null;

class RootErrorBoundary extends React.Component {
  state = { error: initialCaughtError, errorInfo: null, locale: 'en' };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidMount() {
    AsyncStorage.getItem(LANGUAGE_CODE_STORAGE_KEY)
      .then((storedLocale) => {
        if (storedLocale) {
          this.setState({ locale: storedLocale });
        }
      })
      .catch(() => {});
    globalErrorListener = (error) => {
      this.setState((prev) => ({
        error: error || new Error(translateForLocale(prev.locale, 'unknownfatalerror')),
      }));
    };
  }

  componentWillUnmount() {
    globalErrorListener = null;
  }

  componentDidCatch(error, errorInfo) {
    console.error("CRITICAL ERROR CAUGHT BY ROOT ERROR BOUNDARY:", error, errorInfo);
    this.setState({ error, errorInfo });
  }

  handleRestart = () => {
    initialCaughtError = null;
    this.setState({ error: null, errorInfo: null });
  };

  render() {
    if (this.state.error) {
      const loc = this.state.locale;
      return (
        <SafeAreaProvider>
          <SafeAreaView style={styles.container}>
            <View style={styles.content}>
              <Text style={styles.title}>{translateForLocale(loc, 'runtimecrashdetected')}</Text>
              <Text style={styles.message}>
                {String(this.state.error?.message || this.state.error)}
              </Text>
              <ScrollView style={styles.scrollBox}>
                <Text style={styles.stackText}>
                  {String(this.state.error?.stack || translateForLocale(loc, 'nostacktraceavailable'))}
                </Text>
                {this.state.errorInfo?.componentStack && (
                  <Text style={styles.componentStackText}>
                    {this.state.errorInfo.componentStack}
                  </Text>
                )}
              </ScrollView>
              <TouchableOpacity style={styles.button} onPress={this.handleRestart}>
                <Text style={styles.buttonText}>{translateForLocale(loc, 'tryagain')}</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </SafeAreaProvider>
      );
    }
    return <App {...this.props} />;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#121212',
  },
  content: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#FF5252',
    marginBottom: 10,
  },
  message: {
    fontSize: 15,
    color: '#FFFFFF',
    marginBottom: 14,
    fontWeight: '600',
  },
  scrollBox: {
    maxHeight: 320,
    backgroundColor: '#1E1E1E',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#333333',
  },
  stackText: {
    color: '#E0E0E0',
    fontSize: 12,
    fontFamily: 'monospace',
  },
  componentStackText: {
    color: '#81D4FA',
    fontSize: 11,
    fontFamily: 'monospace',
    marginTop: 10,
  },
  button: {
    marginTop: 18,
    backgroundColor: '#6200EA',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 16,
  },
});

if (global.ErrorUtils) {
  global.ErrorUtils.setGlobalHandler((error, isFatal) => {
    console.error("GLOBAL ERRORUTILS EXCEPTION:", error?.message, error?.stack);
    if (globalErrorListener) {
      globalErrorListener(error, isFatal);
    } else {
      initialCaughtError = error;
    }
  });
}

registerRootComponent(RootErrorBoundary);