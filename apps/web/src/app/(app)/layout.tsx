import { Header } from '@/components/Header';
import { UserMenu } from '@/features/auth/UserMenu';

export default function AppLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:outline-2 focus:outline-ring"
      >
        Skip to content
      </a>
      <Header>
        <UserMenu />
      </Header>
      <main
        id="main-content"
        className="mx-auto max-w-content px-8 py-8 has-[[data-wide]]:max-w-[90rem]"
      >
        {children}
      </main>
    </>
  );
}
