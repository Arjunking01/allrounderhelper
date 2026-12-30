import React from 'react';
import { createRoot } from 'react-dom/client';
import { FirstVisitWelcomeCard } from '@/components/FirstVisitWelcomeCard';
const strict = new URLSearchParams(location.search).has('strict');
const ui = <FirstVisitWelcomeCard />;
(window as any).__mount = () => createRoot(document.getElementById('slot')!).render(strict ? <React.StrictMode>{ui}</React.StrictMode> : ui);
(window as any).__mount();
import { usePreferencesStore } from '@/lib/store/preferences';
(window as any).__store = usePreferencesStore;
