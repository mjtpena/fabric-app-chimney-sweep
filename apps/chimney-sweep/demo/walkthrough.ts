import type { DemoScript } from '@x10/shared/demo';

export const script: DemoScript = {
  app: 'chimney-sweep',
  title: 'Chimney Sweep — Cloud Cost Drift',
  scenes: [
    {
      name: 'Skyline',
      say: [
        'Winter rooftops tell you which hearth is burning hot before the bill arrives.',
        'Chimney Sweep watches fourteen cloud and Fabric cost centres with weekday-aware baselines.',
        'Each chimney width scales with monthly budget, and the rising plume shows twenty-eight days of spend.',
        'Pale mist stays inside the expected band; soot-dark puffs mark spikes, level shifts, and slow creep.',
      ],
      run: async (page) => {
        await page.goto('/#/');
        await page.getByTestId('chimney-skyline').waitFor();
      },
    },
    {
      name: 'Lenses and Today',
      say: [
        'Switching to the Projection lens highlights centres on pace to cross budget before month end.',
        'The Today panel ranks open alerts, budget crossings, and active CUSUM alarms.',
        'Selecting an item focuses its chimney and reveals the exact crossing date.',
        'Flipping to the Engineer view shows the same skyline without owner dismissal controls.',
      ],
      run: async (page) => {
        await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Projection/ }).click();
        await page.getByRole('button', { name: /crosses budget/i }).first().click();
        await page.getByRole('radiogroup', { name: 'View as' }).getByRole('radio', { name: /Engineer/ }).click();
      },
    },
    {
      name: 'Soot book and Sweep',
      say: [
        'In the Soot book, every spike, level shift, and creep alert is queued with its score and expected band.',
        'The planned Warehouse V2 migration already arrived explained because it matched an annotation.',
        'In Sweep, engineers annotate upcoming migrations so planned changes never re-fire the same alert.',
      ],
      run: async (page) => {
        await page.goto('/#/soot-book');
        await page.getByRole('heading', { name: 'Soot book' }).waitFor();
        await page.goto('/#/sweep');
        await page.getByRole('heading', { name: 'Sweep' }).waitFor();
      },
    },
    {
      name: 'Draught gauge',
      say: [
        'Draught gauge replays sixty days of history against any threshold.',
        'Turning on the holiday freeze tightens the spike rule from 3.5 to 3.0 while teams are away.',
        'Every rule is transparent and scores cost centres, never the people who own them.',
      ],
      run: async (page) => {
        await page.goto('/#/draught-gauge');
        await page.getByRole('heading', { name: 'Draught gauge' }).waitFor();
        await page.getByRole('switch', { name: /Simulate freeze window/i }).click();
      },
    },
  ],
};
