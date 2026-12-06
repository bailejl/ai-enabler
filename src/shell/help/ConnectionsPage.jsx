/** The Connect and delete help page: drawing connections, the rules, and removing things. */
export default function ConnectionsPage() {
  return (
    <>
      <section>
        <h2>Connect steps</h2>
        <p>
          A connection is an arrow from one step to the next. It shows the direction the work flows.
        </p>
        <ol>
          <li>
            Each step has a connection point on its right edge, where work leaves, and one on its
            left edge, where work arrives. A free point shows when you point at it.
          </li>
          <li>Drag from the right-edge point of one step to the left-edge point of the next.</li>
          <li>Release. The arrow points at the step you released on.</li>
        </ol>
      </section>
      <section>
        <h2>What the app refuses</h2>
        <p>Connections can't form a loop, so work only flows forward. The app also refuses:</p>
        <ul>
          <li>A connection from a step to itself.</li>
          <li>A second connection from one step to the same next step.</li>
        </ul>
        <p>When the app refuses a connection, nothing changes.</p>
      </section>
      <section>
        <h2>Delete a step or a connection</h2>
        <p>
          Select a step or a connection, then press <kbd>Backspace</kbd> or <kbd>Delete</kbd>.
          Deleting a step also deletes the connections to and from it.
        </p>
      </section>
    </>
  )
}
