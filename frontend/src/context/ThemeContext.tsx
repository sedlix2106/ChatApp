import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColorScheme } from 'react-native';

export interface ThemeColors {
  background: string;
  surface: string;
  border: string;
  text: string;
  textSecondary: string;
  primary: string;
  bubbleMine: string;
  bubbleOther: string;
  bubbleTextMine: string;
  bubbleTextOther: string;
  inputBg: string;
  headerBg: string;
  placeholder: string;
}

const light: ThemeColors = {
  background: '#ffffff',
  surface: '#f8f8f8',
  border: '#eeeeee',
  text: '#111111',
  textSecondary: '#666666',
  primary: '#0a7ea4',
  bubbleMine: '#0a7ea4',
  bubbleOther: '#f0f0f0',
  bubbleTextMine: '#ffffff',
  bubbleTextOther: '#111111',
  inputBg: '#ffffff',
  headerBg: '#ffffff',
  placeholder: '#999999',
};

const dark: ThemeColors = {
  background: '#0f0f0f',
  surface: '#1a1a1a',
  border: '#2a2a2a',
  text: '#f1f1f1',
  textSecondary: '#aaaaaa',
  primary: '#2196f3',
  bubbleMine: '#1565c0',
  bubbleOther: '#2a2a2a',
  bubbleTextMine: '#ffffff',
  bubbleTextOther: '#f1f1f1',
  inputBg: '#1e1e1e',
  headerBg: '#1a1a1a',
  placeholder: '#666666',
};

interface ThemeContextType {
  isDark: boolean;
  colors: ThemeColors;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  isDark: false,
  colors: light,
  toggle: () => {},
});

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const systemScheme = useColorScheme();
  const [isDark, setIsDark] = useState(systemScheme === 'dark');

  useEffect(() => {
    AsyncStorage.getItem('theme').then((saved) => {
      if (saved !== null) setIsDark(saved === 'dark');
    });
  }, []);

  const toggle = async () => {
    const next = !isDark;
    setIsDark(next);
    await AsyncStorage.setItem('theme', next ? 'dark' : 'light');
  };

  return (
    <ThemeContext.Provider value={{ isDark, colors: isDark ? dark : light, toggle }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
