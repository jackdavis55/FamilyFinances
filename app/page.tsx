import FinanceApp from '../components/FinanceApp';

export default function Home() {
  return <FinanceApp allowLocal={process.env.NODE_ENV === 'development' && process.env.VERCEL !== '1'} />;
}
