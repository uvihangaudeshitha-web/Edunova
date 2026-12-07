import React from 'react';
import type { AppLanguage } from '../types/edunova';
import { getTranslations } from '../i18n/translations';

interface Props {
  children: React.ReactNode;
  language?: AppLanguage;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('EDUNOVA UI Boundary:', error, info);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      const t = getTranslations(this.props.language ?? 'si');
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
          <div className="max-w-md w-full rounded-2xl glass-panel p-8 text-center space-y-4">
            <h2 className="text-xl font-bold">{t.errBoundaryTitle}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">{t.errBoundaryDesc}</p>
            <p className="text-xs font-mono-tabular text-rose-600 dark:text-rose-400 break-words">
              {this.state.errorMessage.slice(0, 220)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
            >
              {t.reloadBtn}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
