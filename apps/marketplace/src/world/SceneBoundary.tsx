import { Component, type ReactNode } from "react";

export default class SceneBoundary extends Component<{ children: ReactNode; message: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <p role="status">{this.props.message}</p> : this.props.children; }
}
