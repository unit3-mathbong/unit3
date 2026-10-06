import './globals.css';

export const metadata = { title: 'SM Baseball', description: '운동 속에 들어있는 수학' };

export default function RootLayout({ children }) {
  return <html lang="ko"><body>{children}</body></html>;
}
