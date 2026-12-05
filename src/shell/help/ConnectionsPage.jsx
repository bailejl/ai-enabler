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
          <li>Point at a step to show its connection points on the left and right edges.</li>
          <li>Drag from the right edge of one step to another step.</li>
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
          Select a step or a connection, then press Backspace or Delete. Deleting a step also
          deletes the connections to and from it.
        </p>
      </section>
    </>
  )
}
