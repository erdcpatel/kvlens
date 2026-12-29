import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Database } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { ClusterPromptCard } from './ClusterPromptCard';

describe('ClusterPromptCard', () => {
  it('renders target metadata and invokes onAction when clicked', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();

    render(
      <ClusterPromptCard
        icon={Database}
        title="Load Slowlog"
        description="Click to fetch slowlog entries."
        ctaLabel="Fetch Slowlog"
        connectionName="Dev Cluster"
        endpoint="127.0.0.1:7000"
        env="DEV"
        onAction={onAction}
      />,
    );

    expect(screen.getByText('Dev Cluster')).toBeInTheDocument();
    expect(screen.getByText('127.0.0.1:7000')).toBeInTheDocument();
    expect(screen.getByText('DEV')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Fetch Slowlog' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
