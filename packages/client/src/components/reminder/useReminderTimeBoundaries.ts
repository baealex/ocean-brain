import dayjs from 'dayjs';
import { useEffect, useState } from 'react';

const getBoundaries = () => {
    const now = dayjs().startOf('minute');
    return { now: now.toISOString(), tomorrow: now.add(1, 'day').startOf('day').toISOString() };
};

export default function useReminderTimeBoundaries() {
    const [boundaries, setBoundaries] = useState(getBoundaries);

    useEffect(() => {
        let midnightTimer: ReturnType<typeof setTimeout>;
        const refresh = () => {
            const next = getBoundaries();
            setBoundaries((previous) =>
                previous.now === next.now && previous.tomorrow === next.tomorrow ? previous : next,
            );
            clearTimeout(midnightTimer);
            const nextMidnight = dayjs().add(1, 'day').startOf('day').valueOf();
            midnightTimer = setTimeout(refresh, nextMidnight - Date.now());
        };
        const onVisibilityChange = () => {
            if (document.visibilityState === 'visible') refresh();
        };
        refresh();
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', onVisibilityChange);
        return () => {
            clearTimeout(midnightTimer);
            window.removeEventListener('focus', refresh);
            document.removeEventListener('visibilitychange', onVisibilityChange);
        };
    }, []);

    return boundaries;
}
