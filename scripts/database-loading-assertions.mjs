import assert from 'node:assert/strict';

export async function verifyDatabaseLoading(base,user,cookie){
  const headers={Cookie:cookie};
  const [overview,directory]=await Promise.all([
    fetch(`${base}/dashboard/${user}/connection-http/workspace?=home`,{headers}),
    fetch(`${base}/dashboard/${user}/cluster`,{headers}),
  ]);
  assert.equal(overview.status,200);assert.equal(directory.status,200);
  const overviewHTML=await overview.text(),directoryHTML=await directory.text();
  assert.ok(overviewHTML.includes('data-loading="cluster-overview"'),'Initial overview must render a skeleton while database state is unknown');
  assert.ok(!overviewHTML.includes('Connect your first database'),'Empty connection prompt must not render before the first database response');
  assert.ok(directoryHTML.includes('Loading database count'),'Directory must reserve a skeleton for the pending count');
  assert.ok(!directoryHTML.includes('· 0 databases'),'Directory must not claim zero while its count is loading');
  console.log('PASS: initial overview and directory render skeletons without false empty or zero database states.');
}
