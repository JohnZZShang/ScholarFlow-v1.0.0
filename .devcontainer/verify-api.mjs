const base = 'http://127.0.0.1:5178/api';

const post = async (path, body) => {
  const response = await fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
};

const dataset = await post('/analyze/datasets', {
  name: 'codespaces-check',
  csv: 'group,value\nA,1\nB,2\nA,3\nB,4',
});
if (dataset.status !== 201 || !dataset.data.dataset?.id) {
  console.error('dataset create failed', dataset);
  process.exit(1);
}

const run = await post('/analyze/run', {
  lang: 'python',
  datasetId: dataset.data.dataset.id,
  code: [
    'import pandas as pd',
    'import matplotlib.pyplot as plt',
    'df = pd.read_csv("data.csv")',
    'plt.bar(df["group"], df["value"])',
    '',
  ].join('\n'),
});
if (!run.data.run?.ok || !run.data.run?.image) {
  console.error('python run failed', run.data.run);
  process.exit(1);
}
console.log('python plotting via API ok');
