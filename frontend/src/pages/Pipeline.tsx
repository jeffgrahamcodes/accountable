import { usePipeline } from '../api/hooks';
import { PageHeader } from '../components/PageHeader';
import { Board } from '../pipeline/Board';

export function Pipeline() {
  const pipeline = usePipeline();
  if (!pipeline.data) return <PageHeader title="Pipeline" />;
  return <Board pipeline={pipeline.data} />;
}
