"""
Blocks and scenarios served by the test workbench.

BLOCKS registers each block under its production tag (the name edx-platform
uses), so it renders exactly as in the LMS. Tags this repo already registers in
pyproject.toml (like ``_word_cloud_extracted``) work without being listed here.
Tests open a scenario by its key: ``/scenario/<key>/``.
"""

BLOCKS = {
    "word_cloud": "xblock_word_cloud:WordCloudBlock",
}

SCENARIOS = {
    "word_cloud_default": "<word_cloud/>",
    "word_cloud_configured": ('<word_cloud display_name="Fruits" instructions="Name three fruits" num_inputs="3"/>'),
    "word_cloud_no_percents": '<word_cloud num_inputs="2" display_student_percents="false"/>',
    "word_cloud_top_one": '<word_cloud num_inputs="3" num_top_words="1"/>',
    "word_cloud_two_blocks": """
        <vertical_demo>
            <word_cloud display_name="First cloud" num_inputs="1"/>
            <word_cloud display_name="Second cloud" num_inputs="1"/>
        </vertical_demo>
    """,
    "word_cloud_extracted_tag": '<_word_cloud_extracted num_inputs="1"/>',
}
