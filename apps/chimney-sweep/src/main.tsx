import type { ReactNode } from 'react';
import { BookOpen, Flame, Gauge, Info, Sparkles, Upload } from 'lucide-react';

import { mountApp } from '@x10/shared/runtime';

import { App } from './App';
import { config } from './app.config';
import './index.css';

const icons: Record<string, ReactNode> = {
  '/': <Flame className="h-4 w-4" />,
  '/flue': <Upload className="h-4 w-4" />,
  '/soot-book': <BookOpen className="h-4 w-4" />,
  '/sweep': <Sparkles className="h-4 w-4" />,
  '/draught-gauge': <Gauge className="h-4 w-4" />,
  '/about': <Info className="h-4 w-4" />,
};

const nav = config.nav.map((item) => ({
  ...item,
  icon: icons[item.to],
}));

mountApp({ ...config, nav }, <App />);
