import type { ComponentProps } from 'react';
/** Shell primitives: NotificationBadge text/hiding, Table truncation helper classes. Server-rendered, no DOM. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NotificationBadge } from '@/components/ui/NotificationBadge';
import { Table, Td } from '@/components/ui/Table';

describe('NotificationBadge', () => {
  it('renders nothing at zero', () => {
    expect(renderToStaticMarkup(createElement(NotificationBadge, { count: 0 }))).toBe('');
  });

  it('shows the number and speaks "3 waiting"', () => {
    const html = renderToStaticMarkup(createElement(NotificationBadge, { count: 3 }));
    expect(html).toContain('>3<');
    expect(html).toContain('3 waiting');
  });

  it('caps the visible number at 99+ but speaks the real count', () => {
    const html = renderToStaticMarkup(
      createElement(NotificationBadge, { count: 150, tone: 'danger', label: 'open' }),
    );
    expect(html).toContain('99+');
    expect(html).toContain('150 open');
    expect(html).toContain('text-danger-fg');
  });
});

describe('Table', () => {
  it('scrolls sideways only inside its own wrapper', () => {
    const html = renderToStaticMarkup(
      createElement(
        Table,
        { caption: 'Test', fixed: true } as ComponentProps<typeof Table>,
        createElement(
          'tbody',
          null,
          createElement('tr', null, createElement(Td, { truncate: true }, 'x')),
        ),
      ),
    );
    expect(html).toContain('overflow-x-auto');
    expect(html).toContain('table-fixed');
    expect(html).toContain('truncate');
  });
});
