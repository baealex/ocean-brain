import PinnedNotesPanel from './PinnedNotesPanel';

const SidebarPinnedNotes = () => (
    <section className="px-3 pb-2" aria-label="Pinned notes">
        <PinnedNotesPanel nested={false} />
    </section>
);

export default SidebarPinnedNotes;
