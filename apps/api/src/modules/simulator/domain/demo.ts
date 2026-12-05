/** Seed demo users. The simulator only meters these users' panels/connections (gas guard). */
export const DEMO_USERS = [
    {
        name: 'Ayşe', email: 'ayse@example.invalid', panels: 2, connections: [] as number[]
    },
    {
        name: 'Mehmet', email: 'mehmet@example.invalid', panels: 0, connections: [0]
    },
    {
        name: 'Elif', email: 'elif@example.invalid', panels: 1, connections: [0]
    },
    {
        name: 'Can', email: 'can@example.invalid', panels: 0, connections: [0, 1]
    },
];
export const DEMO_EMAILS = DEMO_USERS.map(user => user.email);
