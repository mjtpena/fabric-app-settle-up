import { mountApp } from '@x10/shared/runtime';
import { CheckCircle2, Coins, FileText, Info, Receipt, Scissors } from 'lucide-react';
import type { ReactNode } from 'react';

import { App } from './App';
import { config } from './app.config';
import './index.css';

const navIcons: Record<string, ReactNode> = {
  '/': <Scissors />,
  '/spike': <Receipt />,
  '/settle': <CheckCircle2 />,
  '/statement': <FileText />,
  '/currencies': <Coins />,
  '/about': <Info />,
};

mountApp({ ...config, nav: config.nav.map((n) => ({ ...n, icon: navIcons[n.to] })) }, <App />);
