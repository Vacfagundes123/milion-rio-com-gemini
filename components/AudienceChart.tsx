
import React, { useEffect, useRef } from 'react';
import * as d3 from 'd3';

interface AudienceChartProps {
  data: { option: string; percentage: number }[];
}

const AudienceChart: React.FC<AudienceChartProps> = ({ data }) => {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (data && data.length > 0 && ref.current) {
      const svg = d3.select(ref.current);
      svg.selectAll("*").remove(); // Clear previous chart

      const margin = { top: 20, right: 20, bottom: 40, left: 40 };
      const width = 300 - margin.left - margin.right;
      const height = 200 - margin.top - margin.bottom;

      const x = d3.scaleBand()
        .range([0, width])
        .domain(data.map(d => d.option))
        .padding(0.2);

      const y = d3.scaleLinear()
        .domain([0, 100])
        .range([height, 0]);

      const g = svg.append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);

      g.append("g")
        .attr("class", "axis axis--x")
        .attr("transform", `translate(0,${height})`)
        .call(d3.axisBottom(x))
        .selectAll("text")
        .style("fill", "white");
      
      g.selectAll(".bar")
        .data(data)
        .enter().append("rect")
        .attr("class", "bar")
        .attr("x", d => x(d.option)!)
        .attr("y", d => y(d.percentage))
        .attr("width", x.bandwidth())
        .attr("height", d => height - y(d.percentage))
        .attr("fill", "#4A90E2");

      g.selectAll(".text")
        .data(data)
        .enter()
        .append("text")
        .text(d => `${d.percentage}%`)
        .attr("x", d => x(d.option)! + x.bandwidth() / 2)
        .attr("y", d => y(d.percentage) - 5)
        .attr("text-anchor", "middle")
        .style("fill", "white")
        .style("font-size", "12px");
    }
  }, [data]);

  return <svg ref={ref} width={300} height={200}></svg>;
};

export default AudienceChart;
