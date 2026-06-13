// findDataEdgeロジックの検証(useGridStateから抽出した純粋関数版)
// Excel仕様の4パターンが正しいか確認する

function makeFinder(grid, maxRow, maxCol) {
  const clamp = (p) => ({
    row: Math.min(Math.max(p.row, 0), maxRow),
    col: Math.min(Math.max(p.col, 0), maxCol),
  });
  const delta = (d) => ({
    up: { row: -1, col: 0 }, down: { row: 1, col: 0 },
    left: { row: 0, col: -1 }, right: { row: 0, col: 1 },
  }[d]);
  const isEmpty = (p) => {
    if (p.row < 0 || p.row > maxRow || p.col < 0 || p.col > maxCol) return true;
    const v = grid[p.row]?.[p.col];
    return v === null || v === '' || v === undefined;
  };

  return function findDataEdge(from, direction) {
    const d = delta(direction);
    const sheetEdge = {
      row: d.row === -1 ? 0 : d.row === 1 ? maxRow : from.row,
      col: d.col === -1 ? 0 : d.col === 1 ? maxCol : from.col,
    };
    const next = clamp({ row: from.row + d.row, col: from.col + d.col });
    if (next.row === from.row && next.col === from.col) return from;

    const currentEmpty = isEmpty(from);
    const nextEmpty = isEmpty(next);
    if (currentEmpty && nextEmpty) return sheetEdge;
    if (currentEmpty && !nextEmpty) return next;

    let cursor = next, cursorEmpty = isEmpty(cursor);
    if (!currentEmpty && cursorEmpty) {
      let last = from;
      while (!(cursor.row === last.row && cursor.col === last.col)) {
        if (!cursorEmpty) return last;
        last = cursor;
        cursor = clamp({ row: cursor.row + d.row, col: cursor.col + d.col });
        cursorEmpty = isEmpty(cursor);
      }
      return sheetEdge;
    }
    let last = from;
    while (!(cursor.row === last.row && cursor.col === last.col)) {
      cursorEmpty = isEmpty(cursor);
      if (cursorEmpty) return last;
      last = cursor;
      cursor = clamp({ row: cursor.row + d.row, col: cursor.col + d.col });
    }
    return sheetEdge;
  };
}

// テスト用グリッド(1列、行方向のみ): A1=x A2=x A3=空 A4=空 A5=y A6=空(末尾=row9まで)
const col = ['x', 'x', '', '', 'y', '', '', '', '', ''].map(v => [v]);
const find = makeFinder(col, 9, 0);
const P = (r) => ({ row: r, col: 0 });

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = got.row === want.row && got.col === want.col;
  if (ok) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('  FAIL', name, '-> got row', got.row, 'want row', want.row); }
}

console.log('Ctrl+下 のデータ端ジャンプ:');
// パターン4: A1(データ)→次もデータ → データ末尾 A2(row1)で止まる
check('A1から下: データ連続→末尾A2', find(P(0), 'down'), P(1));
// パターン3: A2(データ)→次が空 → 空が続き次データの直前=最後の空(A4,row3)
check('A2から下: 空区間→次データ直前A4', find(P(1), 'down'), P(3));
// パターン2: A3(空)→次も空 → さらに空... 仕様1: A3空&A4空 → シート端(row9)
check('A3から下: 空連続→シート端', find(P(2), 'down'), P(9));
// パターン2: A4(空)→A5データ → 最初のデータA5(row4)
check('A4から下: 次がデータ→A5', find(P(3), 'down'), P(4));
// パターン3: A5(データ)→A6空 → 以降データ無し → シート端(row9)
check('A5から下: 空のみ→シート端', find(P(4), 'down'), P(9));

console.log('Ctrl+上 のデータ端ジャンプ:');
// A5(データ)→上A4空 → 空続き→次データA2の直前=A3?(row2) いや上方向: A4,A3空,A2データ→直前A3(row2)
check('A5から上: 空区間→A2直前A3', find(P(4), 'up'), P(2));
// A2(データ)→上A1データ→末尾A1(row0)
check('A2から上: データ連続→A1', find(P(1), 'up'), P(0));

console.log(`\n結果: ${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
