import { Button } from '@/components/ui/button';
import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

export function ThemeToggle() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('nodevideo-theme');
    return (
      saved === 'dark' ||
      (saved !== 'light' && !document.documentElement.classList.contains('editor-light'))
    );
  });
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('nodevideo-theme', dark ? 'dark' : 'light');
  }, [dark]);
  return (
    <Button
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={() => setDark((value) => !value)}
      size="icon-sm"
      variant="ghost"
    >
      {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </Button>
  );
}
